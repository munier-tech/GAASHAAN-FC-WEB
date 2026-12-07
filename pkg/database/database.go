package database

import (
	"errors"
	"fmt"
	"gaashaan/backend/pkg/models"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
	"os"
	"strings"
	"time"
)

func Connect(url string) (*gorm.DB, error) {
	if strings.TrimSpace(url) == "" {
		return nil, fmt.Errorf("database connection is not configured (empty DATABASE_URL)")
	}
	cfg := &gorm.Config{}
	// Never emit SQL statements (which can include row data) to production logs.
	if strings.EqualFold(strings.TrimSpace(os.Getenv("APP_ENV")), "production") {
		cfg.Logger = logger.Default.LogMode(logger.Silent)
	}
	db, err := gorm.Open(postgres.Open(url), cfg)
	if err != nil {
		// Wrap without the DSN so credentials/host are never logged.
		return nil, fmt.Errorf("connect to database failed: %w", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("obtain database handle: %w", err)
	}
	// Serverless-friendly pool: a warm function instance reuses a small set of
	// connections; idle connections are closed quickly so they do not linger.
	sqlDB.SetMaxOpenConns(5)
	sqlDB.SetMaxIdleConns(2)
	sqlDB.SetConnMaxLifetime(10 * time.Minute)
	sqlDB.SetConnMaxIdleTime(2 * time.Minute)
	return db, nil
}

func Migrate(db *gorm.DB) error {
	if err := db.AutoMigrate(
		&models.User{}, &models.Player{}, &models.Team{}, &models.Competition{}, &models.Venue{},
		&models.Fixture{}, &models.NewsArticle{}, &models.NewsCategory{}, &models.NewsSource{},
		&models.Transfer{}, &models.ClubHistorySection{}, &models.Sponsor{}, &models.Media{}, &models.RefreshToken{}, &models.Lineup{}, &models.Honor{},
		&models.ClubSettings{}, &models.CustomFieldDefinition{}, &models.WebsiteSection{}, &models.AuditLog{}, &models.ContactMessage{},
	); err != nil {
		return err
	}
	if err := classifyLegacyHonors(db); err != nil {
		return fmt.Errorf("classify legacy honors: %w", err)
	}
	// Drop the legacy single-column unique index on lineups.fixture_id so each
	// fixture can hold two independent lineups (home and away). GORM created it
	// as a standalone unique index (not a table constraint), so it must be
	// dropped with DROP INDEX; the composite (fixture_id, side) index is created
	// by AutoMigrate above.
	db.Exec(`DROP INDEX IF EXISTS idx_lineups_fixture_id`)
	// Backfill the club timezone for fixtures created before end-time management.
	// This never invents an end time: ends_at stays NULL for legacy fixtures so
	// they are flagged for review and keep using the legacy duration fallback.
	db.Exec(`UPDATE fixtures SET timezone = 'Africa/Mogadishu' WHERE timezone IS NULL OR timezone = ''`)
	return nil
}

func classifyLegacyHonors(db *gorm.DB) error {
	if err := db.Model(&models.Honor{}).
		Where("record_type = ?", models.HonorRecordTypeUnclassified).
		Where("BTRIM(winner_name) <> ''").
		Where("LOWER(BTRIM(winner_type)) IN ?", []string{"player", "coach", "staff"}).
		Update("record_type", models.HonorRecordTypeAwardWinner).Error; err != nil {
		return err
	}

	return db.Model(&models.Honor{}).
		Where("record_type = ?", models.HonorRecordTypeUnclassified).
		Where("LOWER(BTRIM(winner_type)) = ?", "team").
		Where("LOWER(BTRIM(category)) IN ?", []string{"trophy", "championship"}).
		Where("(LOWER(title) LIKE ? OR LOWER(title) LIKE ? OR LOWER(title) LIKE ? OR LOWER(title) LIKE ?)",
			"%champion%", "%winner%", "%cup%", "%promotion%").
		Update("record_type", models.HonorRecordTypeClubAchievement).Error
}

func EnsureAdmin(db *gorm.DB, email, password string) error {
	if email == "" {
		return nil
	}
	var count int64
	if err := db.Model(&models.User{}).Where("role = ?", "admin").Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	u := models.User{Name: "Site Administrator", Email: strings.ToLower(strings.TrimSpace(email)), PasswordHash: string(hash), Role: "admin", Active: true}
	if err := db.Create(&u).Error; err != nil {
		return fmt.Errorf("create initial admin: %w", err)
	}
	return nil
}

var ErrNotFound = errors.New("not found")
