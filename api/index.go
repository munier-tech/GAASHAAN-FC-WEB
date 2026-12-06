package handler

import (
	"net/http"
	"sync"

	backendapi "gaashaan/backend/internal/api"
	"gaashaan/backend/internal/config"
	"gaashaan/backend/internal/database"

	"github.com/gin-gonic/gin"
)

// Vercel Go file-based function. It builds the existing Gin engine once (safe
// across cold starts and concurrent requests) and serves every /api/v1/* route
// through it. No permanent HTTP listener is started and no scheduler goroutine
// runs here — fixture reconciliation happens per-request. Schema migration and
// admin seeding run only when AUTO_MIGRATE is enabled (off in production).
var (
	once    sync.Once
	engine  *gin.Engine
	initErr error
)

func build() {
	cfg, err := config.Load()
	if err != nil {
		initErr = err
		return
	}
	if cfg.Environment == "production" {
		gin.SetMode(gin.ReleaseMode)
	}
	db, err := database.Connect(cfg.DatabaseURL)
	if err != nil {
		initErr = err
		return
	}
	if cfg.AutoMigrate {
		if err := database.Migrate(db); err != nil {
			initErr = err
			return
		}
		if err := database.EnsureAdmin(db, cfg.AdminEmail, cfg.AdminPassword); err != nil {
			initErr = err
			return
		}
	}
	r := gin.New()
	r.Use(gin.Recovery(), backendapi.CORS(cfg.AllowedOrigins))
	r.GET("/healthz", func(c *gin.Context) { c.JSON(http.StatusOK, gin.H{"status": "ok"}) })
	backendapi.Register(r, db, cfg.JWTSecret, cfg.UploadDir, cfg.OpenAIAPIKey, cfg.OpenAIModel)
	engine = r
}

// Handler is the Vercel Go entry point (http.HandlerFunc signature).
func Handler(w http.ResponseWriter, r *http.Request) {
	once.Do(build)
	if initErr != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusServiceUnavailable)
		_, _ = w.Write([]byte(`{"error":"api unavailable"}`))
		return
	}
	// Vercel may rewrite /api/v1/* to this function; recover the original path
	// so the Gin routes (registered under /api/v1) match correctly.
	if p := r.Header.Get("x-vercel-matched-path"); p != "" {
		r.URL.Path = p
	}
	engine.ServeHTTP(w, r)
}