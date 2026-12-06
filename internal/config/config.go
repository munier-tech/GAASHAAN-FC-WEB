package config

import (
	"errors"
	"net"
	"net/url"
	"os"
	"strconv"
)

type Config struct {
	Port, Environment, DatabaseURL, JWTSecret, AdminEmail, AdminPassword, AllowedOrigins, UploadDir string
	OpenAIAPIKey, OpenAIModel                                                                       string
	AutoMigrate                                                                                     bool
}

func Load() (Config, error) {
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		databaseURL = buildDatabaseURL()
	}
	c := Config{
		Port: firstEnvDefault("8088", "PORT", "API_PORT"), Environment: env("APP_ENV", "development"),
		DatabaseURL: databaseURL, JWTSecret: os.Getenv("JWT_SECRET"),
		AdminEmail: os.Getenv("ADMIN_EMAIL"), AdminPassword: os.Getenv("ADMIN_PASSWORD"),
		AllowedOrigins: env("ALLOWED_ORIGINS", "http://localhost:5174"), UploadDir: env("UPLOAD_DIR", "./uploads"),
		OpenAIAPIKey: os.Getenv("OPENAI_API_KEY"), OpenAIModel: env("OPENAI_MODEL", "gpt-4o-mini"),
		// AutoMigrate runs the (slow, information_schema-heavy) schema sync and
		// admin seeding. It defaults on for local/dev but MUST be disabled on
		// serverless (AUTO_MIGRATE=false) where a cold start cannot afford the
		// many round-trips AutoMigrate makes against Neon; the schema is applied
		// once out-of-band instead.
		AutoMigrate: env("AUTO_MIGRATE", "true") != "false",
	}
	if c.DatabaseURL == "" || len(c.JWTSecret) < 32 {
		return c, errors.New("DATABASE_URL and a JWT_SECRET of at least 32 characters are required")
	}
	if (c.AdminEmail == "") != (c.AdminPassword == "") {
		return c, errors.New("set both ADMIN_EMAIL and ADMIN_PASSWORD to provision the initial admin")
	}
	if c.AdminPassword != "" && len(c.AdminPassword) < 12 {
		return c, errors.New("ADMIN_PASSWORD must be at least 12 characters")
	}
	return c, nil
}

func buildDatabaseURL() string {
	host := env("DB_HOST", "localhost")
	user := firstEnv("DB_USER", "POSTGRES_USER")
	password := firstEnv("DB_PASSWORD", "POSTGRES_PASSWORD")
	database := firstEnv("DB_NAME", "POSTGRES_DB")
	if host == "" || user == "" || password == "" || database == "" {
		return ""
	}
	port, err := strconv.Atoi(env("DB_PORT", "5432"))
	if err != nil || port < 1 || port > 65535 {
		return ""
	}
	u := url.URL{
		Scheme: "postgres",
		User:   url.UserPassword(user, password),
		Host:   net.JoinHostPort(host, strconv.Itoa(port)),
		Path:   "/" + database,
	}
	query := url.Values{}
	query.Set("sslmode", env("DB_SSLMODE", "disable"))
	u.RawQuery = query.Encode()
	return u.String()
}

func env(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

// firstEnv returns the first non-empty environment variable among keys.
func firstEnv(keys ...string) string {
	for _, key := range keys {
		if value := os.Getenv(key); value != "" {
			return value
		}
	}
	return ""
}

// firstEnvDefault returns the first non-empty environment variable among keys,
// or fallback when none are set.
func firstEnvDefault(fallback string, keys ...string) string {
	if value := firstEnv(keys...); value != "" {
		return value
	}
	return fallback
}
