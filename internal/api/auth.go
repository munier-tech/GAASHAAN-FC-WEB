package api

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"os"
	"strings"
	"time"

	"gaashaan/backend/internal/models"
	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// Access tokens are short-lived (5 minutes); refresh tokens live for 3 days and
// are rotated on every use. A refresh token can never be used as an access token.
// The refresh token is stored ONLY in an HttpOnly cookie (never in the response
// body or localStorage); only its hash is persisted in PostgreSQL.
const (
	accessTokenTTL  = 5 * time.Minute
	refreshTokenTTL = 72 * time.Hour
	refreshCookie   = "gaashaan_refresh"
)

func secureCookies() bool { return strings.EqualFold(strings.TrimSpace(os.Getenv("APP_ENV")), "production") }

func setRefreshCookie(c *gin.Context, raw string) {
	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie(refreshCookie, raw, int(refreshTokenTTL.Seconds()), "/api/v1", "", secureCookies(), true)
}

func clearRefreshCookie(c *gin.Context) {
	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie(refreshCookie, "", -1, "/api/v1", "", secureCookies(), true)
}

type claims struct {
	UserID uint   `json:"uid"`
	Role   string `json:"role"`
	Type   string `json:"typ"`
	jwt.RegisteredClaims
}

func hashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func signToken(secret string, userID uint, role, typ string, ttl time.Duration) (string, error) {
	now := time.Now()
	// A unique JWT ID (jti) guarantees every token is distinct even when two are
	// issued in the same second; without it, identical claims would produce an
	// identical refresh-token hash and rotation would collide on the unique index.
	jti := make([]byte, 16)
	if _, err := rand.Read(jti); err != nil {
		return "", err
	}
	t := jwt.NewWithClaims(jwt.SigningMethodHS256, claims{
		UserID: userID,
		Role:   role,
		Type:   typ,
		RegisteredClaims: jwt.RegisteredClaims{
			ID:        hex.EncodeToString(jti),
			ExpiresAt: jwt.NewNumericDate(now.Add(ttl)),
			IssuedAt:  jwt.NewNumericDate(now),
		},
	})
	return t.SignedString([]byte(secret))
}

// issueTokens creates an access+refresh pair and persists the hashed refresh token.
func issueTokens(db *gorm.DB, secret string, user *models.User) (string, string, error) {
	access, err := signToken(secret, user.ID, user.Role, "access", accessTokenTTL)
	if err != nil {
		return "", "", err
	}
	refresh, err := signToken(secret, user.ID, user.Role, "refresh", refreshTokenTTL)
	if err != nil {
		return "", "", err
	}
	if err := db.Create(&models.RefreshToken{UserID: user.ID, TokenHash: hashToken(refresh), ExpiresAt: time.Now().Add(refreshTokenTTL)}).Error; err != nil {
		return "", "", err
	}
	return access, refresh, nil
}

func login(db *gorm.DB, secret string) gin.HandlerFunc {
	return func(c *gin.Context) {
		var input struct {
			Email    string `json:"email" binding:"required,email"`
			Password string `json:"password" binding:"required"`
		}
		if c.ShouldBindJSON(&input) != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "valid email and password are required"})
			return
		}
		var user models.User
		if db.Where("email = ? AND active = ?", strings.ToLower(strings.TrimSpace(input.Email)), true).First(&user).Error != nil || bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(input.Password)) != nil {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid credentials"})
			return
		}
		access, refresh, err := issueTokens(db, secret, &user)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "could not create session"})
			return
		}
		setRefreshCookie(c, refresh)
		c.JSON(http.StatusOK, gin.H{
			"token": access,
			"user":  gin.H{"id": user.ID, "name": user.Name, "email": user.Email, "role": user.Role},
		})
	}
}

// refresh validates the refresh token (from the HttpOnly cookie, with a body
// fallback for non-browser clients), rotates it (single use) and returns a new
// access token plus a rotated cookie.
func refresh(db *gorm.DB, secret string) gin.HandlerFunc {
	return func(c *gin.Context) {
		raw, _ := c.Cookie(refreshCookie)
		raw = strings.TrimSpace(raw)
		if raw == "" {
			var input struct {
				RefreshToken string `json:"refreshToken"`
			}
			_ = c.ShouldBindJSON(&input)
			raw = strings.TrimSpace(input.RefreshToken)
		}
		if raw == "" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "refresh token is required"})
			return
		}
		token, err := jwt.ParseWithClaims(raw, &claims{}, func(t *jwt.Token) (any, error) {
			if t.Method != jwt.SigningMethodHS256 {
				return nil, jwt.ErrTokenSignatureInvalid
			}
			return []byte(secret), nil
		})
		if err != nil || !token.Valid {
			clearRefreshCookie(c)
			c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid or expired refresh token"})
			return
		}
		cl, ok := token.Claims.(*claims)
		if !ok || cl.Type != "refresh" {
			clearRefreshCookie(c)
			c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid refresh token"})
			return
		}
		// The presented token must still exist in storage (not revoked/rotated).
		var stored models.RefreshToken
		if db.Where("token_hash = ?", hashToken(raw)).First(&stored).Error != nil {
			clearRefreshCookie(c)
			c.JSON(http.StatusUnauthorized, gin.H{"error": "refresh token has been revoked"})
			return
		}
		var user models.User
		if db.First(&user, cl.UserID).Error != nil || !user.Active {
			clearRefreshCookie(c)
			c.JSON(http.StatusUnauthorized, gin.H{"error": "account is no longer active"})
			return
		}
		// Rotate: delete the used token, then issue a fresh pair.
		db.Delete(&stored)
		access, newRefresh, err := issueTokens(db, secret, &user)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "could not refresh session"})
			return
		}
		setRefreshCookie(c, newRefresh)
		c.JSON(http.StatusOK, gin.H{"token": access})
	}
}

// logout revokes every refresh token for the current admin.
func logout(db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		userID, _ := c.Get("userID")
		if id, ok := userID.(uint); ok {
			db.Where("user_id = ?", id).Delete(&models.RefreshToken{})
		}
		clearRefreshCookie(c)
		c.Status(http.StatusNoContent)
	}
}

func requireAdmin(secret string) gin.HandlerFunc {
	return func(c *gin.Context) {
		parts := strings.SplitN(c.GetHeader("Authorization"), " ", 2)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "authentication required"})
			return
		}
		token, err := jwt.ParseWithClaims(parts[1], &claims{}, func(t *jwt.Token) (any, error) {
			if t.Method != jwt.SigningMethodHS256 {
				return nil, jwt.ErrTokenSignatureInvalid
			}
			return []byte(secret), nil
		})
		if err != nil || !token.Valid {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid or expired session"})
			return
		}
		cl, ok := token.Claims.(*claims)
		if !ok || cl.Role != "admin" {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "admin access required"})
			return
		}
		if cl.Type != "access" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid token type"})
			return
		}
		c.Set("userID", cl.UserID)
		c.Next()
	}
}