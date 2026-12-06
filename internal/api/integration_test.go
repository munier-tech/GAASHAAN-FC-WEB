package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"gaashaan/backend/internal/config"
	"gaashaan/backend/internal/database"
	"gaashaan/backend/internal/models"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// newIntegrationServer connects to an ISOLATED, DISPOSABLE test database,
// migrates it, ensures an admin exists and returns a router plus the admin
// credentials.
//
// Safety (destructive tests: AutoMigrate + Unscoped deletes):
//   - The database comes ONLY from TEST_DATABASE_URL. The production
//     DATABASE_URL is never used as a fallback and .env is never loaded.
//   - The operator must explicitly opt in with ALLOW_DISPOSABLE_TEST_DB=true,
//     confirming the target is a throwaway database.
//   - Production-looking URLs (Neon/neondb, or identical to DATABASE_URL) are
//     rejected before any migration or destructive query runs.
//   - When not configured, the tests are skipped (not failed) so `go test ./...`
//     stays green and production data is never touched. Assertions are unchanged.
func newIntegrationServer(t *testing.T) (*gin.Engine, *gorm.DB, string, string) {
	t.Helper()
	testDB := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if testDB == "" {
		t.Skip("integration tests require TEST_DATABASE_URL pointing at a disposable test database; skipping to protect production data")
	}
	if !isValidPostgresURL(testDB) {
		t.Fatalf("refusing to run integration tests: TEST_DATABASE_URL is not a valid PostgreSQL URL (expected postgres:// or postgresql://)")
	}
	if !strings.EqualFold(strings.TrimSpace(os.Getenv("ALLOW_DISPOSABLE_TEST_DB")), "true") {
		t.Skip("set ALLOW_DISPOSABLE_TEST_DB=true to confirm TEST_DATABASE_URL is a disposable database before running destructive integration tests")
	}
	if looksLikeProduction(testDB) {
		t.Fatalf("refusing to run destructive integration tests: TEST_DATABASE_URL looks like a production database")
	}
	// Compare against DATABASE_URL for safety only; never use it as a connection.
	if prod := strings.TrimSpace(os.Getenv("DATABASE_URL")); prod != "" && sameDatabase(testDB, prod) {
		t.Fatalf("refusing to run destructive integration tests: TEST_DATABASE_URL matches the production DATABASE_URL")
	}
	cfg := config.Config{
		DatabaseURL:    testDB,
		JWTSecret:      "integration-test-secret-key-0123456789",
		AdminEmail:     "admin@integration.test",
		AdminPassword:  "integration-test-password",
		Environment:    "test",
		AllowedOrigins: "*",
		UploadDir:      t.TempDir(),
		AutoMigrate:    true,
	}
	db, err := database.Connect(cfg.DatabaseURL)
	if err != nil {
		t.Skipf("test database unavailable: %v", err)
	}
	if err := database.Migrate(db); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	if err := database.EnsureAdmin(db, cfg.AdminEmail, cfg.AdminPassword); err != nil {
		t.Fatalf("ensure admin: %v", err)
	}
	gin.SetMode(gin.TestMode)
	r := gin.New()
	Register(r, db, cfg.JWTSecret, t.TempDir(), cfg.OpenAIAPIKey, cfg.OpenAIModel)
	return r, db, cfg.AdminEmail, cfg.AdminPassword
}

// isValidPostgresURL reports whether rawURL is a syntactically valid PostgreSQL
// connection URL (postgres:// or postgresql://) with a host and database path.
func isValidPostgresURL(rawURL string) bool {
	u, err := url.Parse(rawURL)
	if err != nil {
		return false
	}
	scheme := strings.ToLower(u.Scheme)
	if scheme != "postgres" && scheme != "postgresql" {
		return false
	}
	if u.Hostname() == "" {
		return false
	}
	if strings.TrimPrefix(u.Path, "/") == "" {
		return false
	}
	return true
}

// looksLikeProduction reports whether rawURL targets a known production-style
// database (Neon host or the default "neondb" database name).
func looksLikeProduction(rawURL string) bool {
	u, err := url.Parse(rawURL)
	if err != nil {
		return false
	}
	host := strings.ToLower(u.Hostname())
	if strings.Contains(host, "neon.tech") || strings.Contains(host, "pooler") {
		return true
	}
	if strings.EqualFold(strings.TrimPrefix(u.Path, "/"), "neondb") {
		return true
	}
	return false
}

// sameDatabase compares two URLs by host, port and database path (ignoring
// credentials) to detect an accidental production target.
func sameDatabase(a, b string) bool {
	ua, err1 := url.Parse(a)
	ub, err2 := url.Parse(b)
	if err1 != nil || err2 != nil {
		return false
	}
	return strings.EqualFold(ua.Hostname(), ub.Hostname()) &&
		ua.Port() == ub.Port() &&
		strings.EqualFold(strings.TrimPrefix(ua.Path, "/"), strings.TrimPrefix(ub.Path, "/"))
}

func doJSON(t *testing.T, r *gin.Engine, method, path, token string, body any) (int, map[string]any) {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode body: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	out := map[string]any{}
	_ = json.Unmarshal(rec.Body.Bytes(), &out)
	return rec.Code, out
}

// doJSONCookie is like doJSON but also returns the refresh cookie value parsed
// from the Set-Cookie header, and can send an existing cookie back on the request.
func doJSONCookie(t *testing.T, r *gin.Engine, method, path, token, cookie string, body any) (int, map[string]any, string) {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encode body: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	if cookie != "" {
		req.Header.Set("Cookie", refreshCookie+"="+cookie)
	}
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	out := map[string]any{}
	_ = json.Unmarshal(rec.Body.Bytes(), &out)
	issued := ""
	for _, sc := range rec.Result().Cookies() {
		if sc.Name == refreshCookie {
			issued = sc.Value
		}
	}
	return rec.Code, out, issued
}

func adminToken(t *testing.T, r *gin.Engine, email, password string) string {
	t.Helper()
	code, out := doJSON(t, r, http.MethodPost, "/api/v1/auth/login", "", map[string]any{
		"email": email, "password": password,
	})
	if code != http.StatusOK {
		t.Fatalf("login status = %d (%v)", code, out)
	}
	tok, _ := out["token"].(string)
	if tok == "" {
		t.Fatal("login returned no token")
	}
	return tok
}

// TestScorePersistence is the regression guard for the reported "0-1 shows -13"
// bug. It drives the full stack (JSON DTO -> Gin binding -> GORM -> Postgres ->
// JSON response) for the exact score lines that were reported plus edge cases,
// asserting the persisted/returned values are byte-for-byte the input.
func TestScorePersistence(t *testing.T) {
	r, db, email, password := newIntegrationServer(t)
	token := adminToken(t, r, email, password)

	cases := []struct{ home, away int }{
		{0, 1}, {1, 0}, {2, 3}, {3, 2}, {0, 0},
	}
	created := []uint{}
	defer func() {
		for _, id := range created {
			db.Delete(&models.Fixture{}, id)
		}
	}()

	for _, tc := range cases {
		code, out := doJSON(t, r, http.MethodPost, "/api/v1/admin/fixtures", token, map[string]any{
			"homeTeam": "ZZTest Home", "awayTeam": "ZZTest Away",
			"status": "completed", "published": true,
			"homeScore": tc.home, "awayScore": tc.away,
			"kickoff": "2020-01-01T12:00:00Z",
		})
		if code != http.StatusOK {
			t.Fatalf("create fixture %d-%d status = %d (%v)", tc.home, tc.away, code, out)
		}
		data, _ := out["data"].(map[string]any)
		id := uint(data["id"].(float64))
		created = append(created, id)

		if got := int(data["homeScore"].(float64)); got != tc.home {
			t.Fatalf("home score = %d, want %d", got, tc.home)
		}
		if got := int(data["awayScore"].(float64)); got != tc.away {
			t.Fatalf("away score = %d, want %d", got, tc.away)
		}

		// Read it back through the public list endpoint.
		_, list := doJSON(t, r, http.MethodGet, "/api/v1/fixtures?status=completed", "", nil)
		found := false
		if arr, ok := list["data"].([]any); ok {
			for _, it := range arr {
				m := it.(map[string]any)
				if uint(m["id"].(float64)) == id {
					found = true
					if int(m["homeScore"].(float64)) != tc.home || int(m["awayScore"].(float64)) != tc.away {
						t.Fatalf("persisted %d-%d mismatch: %v", tc.home, tc.away, m)
					}
				}
			}
		}
		if !found {
			t.Fatalf("fixture %d not found in public list", id)
		}
	}

	// Negative scores must be rejected.
	code, _ := doJSON(t, r, http.MethodPost, "/api/v1/admin/fixtures", token, map[string]any{
		"homeTeam": "ZZTest", "awayTeam": "ZZTest", "status": "completed",
		"homeScore": -13, "awayScore": 1,
	})
	if code != http.StatusBadRequest {
		t.Fatalf("negative score status = %d, want 400", code)
	}
}

// TestRefreshTokenRotation verifies access/refresh issuance, single-use rotation
// and that a rotated (old) refresh token can no longer be used.
func TestRefreshTokenRotation(t *testing.T) {
	r, _, email, password := newIntegrationServer(t)

	// Login: the refresh token is delivered ONLY as an HttpOnly cookie.
	code, login, loginCookie := doJSONCookie(t, r, http.MethodPost, "/api/v1/auth/login", "", "", map[string]any{
		"email": email, "password": password,
	})
	if code != http.StatusOK {
		t.Fatalf("login = %d (%v)", code, login)
	}
	if _, present := login["refreshToken"]; present {
		t.Fatal("refresh token must not appear in the response body")
	}
	if loginCookie == "" {
		t.Fatal("no refresh cookie issued")
	}

	// Refresh using the cookie: a new access token + a rotated cookie.
	code, rotated, rotatedCookie := doJSONCookie(t, r, http.MethodPost, "/api/v1/auth/refresh", "", loginCookie, nil)
	if code != http.StatusOK {
		t.Fatalf("refresh = %d (%v)", code, rotated)
	}
	if rotatedCookie == "" || rotatedCookie == loginCookie {
		t.Fatal("refresh cookie was not rotated")
	}

	// The old refresh cookie must now be rejected (revoked after rotation).
	code, _, _ = doJSONCookie(t, r, http.MethodPost, "/api/v1/auth/refresh", "", loginCookie, nil)
	if code != http.StatusUnauthorized {
		t.Fatalf("reused refresh status = %d, want 401", code)
	}
}

// TestLineupPerFixturePersistence verifies that lineups persist in Postgres,
// reload, are published, and never mix between two fixtures.
func TestLineupPerFixturePersistence(t *testing.T) {
	r, db, email, password := newIntegrationServer(t)
	token := adminToken(t, r, email, password)

	// Ensure at least 12 published players exist.
	var count int64
	db.Model(&models.Player{}).Where("published = ?", true).Count(&count)
	createdPlayers := []uint{}
	i := 0
	for count < 12 {
		i++
		p := models.Player{Name: "ZZTest Player", Slug: "zztest-player-" + strconv.Itoa(i) + "-" + strconv.FormatInt(time.Now().UnixNano(), 10), Position: "Midfielder", Published: true}
		if err := db.Create(&p).Error; err != nil {
			t.Fatalf("create player: %v", err)
		}
		createdPlayers = append(createdPlayers, p.ID)
		count++
	}
	defer func() {
		for _, id := range createdPlayers {
			db.Unscoped().Delete(&models.Player{}, id)
		}
	}()

	var players []models.Player
	db.Where("published = ?", true).Order("id ASC").Limit(12).Find(&players)
	if len(players) < 12 {
		t.Fatalf("need 12 published players, have %d", len(players))
	}

	// Create two dedicated fixtures so the test never touches real data.
	fixtures := []models.Fixture{}
	for k := 0; k < 2; k++ {
		f := models.Fixture{HomeTeam: "ZZTest Home", AwayTeam: "ZZTest Away", Status: "upcoming", Published: true}
		if err := db.Create(&f).Error; err != nil {
			t.Fatalf("create fixture: %v", err)
		}
		fixtures = append(fixtures, f)
	}
	defer func() {
		for _, f := range fixtures {
			db.Unscoped().Delete(&models.Fixture{}, f.ID)
		}
		db.Unscoped().Where("fixture_id IN ?", []uint{fixtures[0].ID, fixtures[1].ID}).Delete(&models.Lineup{})
	}()

	makeStarters := func(offset int, captainIdx int) []map[string]any {
		out := []map[string]any{}
		for i := 0; i < 11; i++ {
			p := players[(i+offset)%len(players)]
			out = append(out, map[string]any{
				"playerId": p.ID, "name": p.Name, "number": p.Number,
				"slot": "MID", "x": 10 + i*8, "y": 50, "captain": i == captainIdx,
			})
		}
		return out
	}

	a, b := fixtures[0], fixtures[1]
	code, out := doJSON(t, r, http.MethodPut, "/api/v1/admin/fixtures/"+strconv.FormatUint(uint64(a.ID), 10)+"/lineup", token, map[string]any{
		"formation": "4-3-3", "starters": makeStarters(0, 0), "substitutes": []any{}, "published": true,
	})
	if code != http.StatusOK {
		t.Fatalf("save lineup A = %d (%v)", code, out)
	}
	code, out = doJSON(t, r, http.MethodPut, "/api/v1/admin/fixtures/"+strconv.FormatUint(uint64(b.ID), 10)+"/lineup", token, map[string]any{
		"formation": "4-4-2", "starters": makeStarters(3, 1), "substitutes": []any{}, "published": true,
	})
	if code != http.StatusOK {
		t.Fatalf("save lineup B = %d (%v)", code, out)
	}

	_, pubA := doJSON(t, r, http.MethodGet, "/api/v1/fixtures/"+strconv.FormatUint(uint64(a.ID), 10)+"/lineup", "", nil)
	_, pubB := doJSON(t, r, http.MethodGet, "/api/v1/fixtures/"+strconv.FormatUint(uint64(b.ID), 10)+"/lineup", "", nil)
	dataA, _ := pubA["data"].(map[string]any)
	dataB, _ := pubB["data"].(map[string]any)
	if dataA == nil || dataB == nil {
		t.Fatal("published lineups not returned publicly")
	}
	if dataA["formation"] != "4-3-3" || dataB["formation"] != "4-4-2" {
		t.Fatalf("formations mixed: A=%v B=%v", dataA["formation"], dataB["formation"])
	}
	startersA, _ := dataA["starters"].([]any)
	startersB, _ := dataB["starters"].([]any)
	if len(startersA) != 11 || len(startersB) != 11 {
		t.Fatalf("starters count A=%d B=%d", len(startersA), len(startersB))
	}
	firstA := startersA[0].(map[string]any)["playerId"]
	firstB := startersB[0].(map[string]any)["playerId"]
	if firstA == firstB {
		t.Fatal("lineups are mixed between fixtures (same first starter)")
	}
}

// TestFixtureUpdate reproduces the "editing a fixture fails" bug and guards the
// full update path: date, venue, teams, optional fields, zero-value scores and
// persistence after re-fetch, plus rejection of genuinely invalid data.
func TestFixtureUpdate(t *testing.T) {
	r, db, email, password := newIntegrationServer(t)
	token := adminToken(t, r, email, password)

	// Create a fixture to edit.
	code, out := doJSON(t, r, http.MethodPost, "/api/v1/admin/fixtures", token, map[string]any{
		"homeTeam": "Alpha FC", "awayTeam": "Beta FC", "status": "upcoming",
		"venue": "Old Ground", "competition": "League", "published": true,
		"kickoff": "2021-01-01T10:00:00Z",
	})
	if code != http.StatusOK {
		t.Fatalf("create fixture = %d (%v)", code, out)
	}
	data, _ := out["data"].(map[string]any)
	id := uint(data["id"].(float64))
	defer db.Unscoped().Delete(&models.Fixture{}, id)
	idStr := strconv.FormatUint(uint64(id), 10)

	// Update date, venue, teams, optional fields and zero-value scores.
	code, out = doJSON(t, r, http.MethodPatch, "/api/v1/admin/fixtures/"+idStr, token, map[string]any{
		"homeTeam": "Gamma FC", "awayTeam": "Delta FC",
		"venue": "New Stadium", "competition": "Cup",
		"status": "completed", "published": false,
		"homeScore": 0, "awayScore": 0,
		"kickoff": "2022-02-02T15:30:00Z",
	})
	if code != http.StatusOK {
		t.Fatalf("update fixture = %d (%v)", code, out)
	}
	data, _ = out["data"].(map[string]any)
	if data["venue"] != "New Stadium" || data["homeTeam"] != "Gamma FC" || data["awayTeam"] != "Delta FC" {
		t.Fatalf("update response wrong: %v", data)
	}
	if int(data["homeScore"].(float64)) != 0 || int(data["awayScore"].(float64)) != 0 {
		t.Fatalf("zero scores not preserved: %v", data)
	}
	if data["published"] != false {
		t.Fatalf("published=false not preserved: %v", data["published"])
	}

	// Re-fetch from the DB and confirm persistence.
	var stored models.Fixture
	if err := db.First(&stored, id).Error; err != nil {
		t.Fatalf("reload fixture: %v", err)
	}
	if stored.Venue != "New Stadium" || stored.HomeTeam != "Gamma FC" || stored.AwayTeam != "Delta FC" {
		t.Fatalf("persisted values wrong: %+v", stored)
	}
	if stored.HomeScore == nil || *stored.HomeScore != 0 || stored.AwayScore == nil || *stored.AwayScore != 0 {
		t.Fatalf("persisted zero scores wrong: %+v", stored)
	}
	if stored.Published {
		t.Fatal("published=false did not persist")
	}
	if stored.Kickoff.UTC().Format("2006-01-02T15:04") != "2022-02-02T15:30" {
		t.Fatalf("kickoff date did not persist: %v", stored.Kickoff)
	}

	// Genuinely invalid data (empty home team) must be rejected.
	code, _ = doJSON(t, r, http.MethodPatch, "/api/v1/admin/fixtures/"+idStr, token, map[string]any{
		"homeTeam": "", "awayTeam": "Delta FC",
	})
	if code != http.StatusBadRequest {
		t.Fatalf("invalid update status = %d, want 400", code)
	}
}

// TestLineupUnpublishedHidden verifies the public endpoint never returns an
// unpublished lineup, and that publishing it makes it visible.
func TestLineupUnpublishedHidden(t *testing.T) {
	r, db, email, password := newIntegrationServer(t)
	token := adminToken(t, r, email, password)

	var count int64
	db.Model(&models.Player{}).Where("published = ?", true).Count(&count)
	created := []uint{}
	i := 0
	for count < 12 {
		i++
		p := models.Player{Name: "ZZTest Player", Slug: "zztest-lineup-" + strconv.Itoa(i) + "-" + strconv.FormatInt(time.Now().UnixNano(), 10), Position: "Midfielder", Published: true}
		if err := db.Create(&p).Error; err != nil {
			t.Fatalf("create player: %v", err)
		}
		created = append(created, p.ID)
		count++
	}
	defer func() {
		for _, id := range created {
			db.Unscoped().Delete(&models.Player{}, id)
		}
	}()

	var players []models.Player
	db.Where("published = ?", true).Order("id ASC").Limit(12).Find(&players)

	var fx models.Fixture
	fx = models.Fixture{HomeTeam: "ZZ Home", AwayTeam: "ZZ Away", Status: "upcoming", Kickoff: time.Now().Add(time.Hour), Published: true}
	if err := db.Create(&fx).Error; err != nil {
		t.Fatalf("create fixture: %v", err)
	}
	defer func() {
		db.Unscoped().Where("fixture_id = ?", fx.ID).Delete(&models.Lineup{})
		db.Unscoped().Delete(&models.Fixture{}, fx.ID)
	}()
	fxStr := strconv.FormatUint(uint64(fx.ID), 10)

	starters := make([]map[string]any, 0, 11)
	for k := 0; k < 11; k++ {
		p := players[k]
		starters = append(starters, map[string]any{"playerId": p.ID, "name": p.Name, "number": p.Number, "slot": "MID", "x": 10 + k*8, "y": 50, "captain": k == 0})
	}

	// Save unpublished.
	code, out := doJSON(t, r, http.MethodPut, "/api/v1/admin/fixtures/"+fxStr+"/lineup", token, map[string]any{
		"formation": "4-3-3", "starters": starters, "substitutes": []any{}, "published": false,
	})
	if code != http.StatusOK {
		t.Fatalf("save unpublished lineup = %d (%v)", code, out)
	}
	_, pub := doJSON(t, r, http.MethodGet, "/api/v1/fixtures/"+fxStr+"/lineup", "", nil)
	if pub["data"] != nil {
		t.Fatal("unpublished lineup must not be public")
	}

	// Publish it.
	code, _ = doJSON(t, r, http.MethodPut, "/api/v1/admin/fixtures/"+fxStr+"/lineup", token, map[string]any{
		"formation": "4-3-3", "starters": starters, "substitutes": []any{}, "published": true,
	})
	if code != http.StatusOK {
		t.Fatalf("publish lineup = %d", code)
	}
	_, pub = doJSON(t, r, http.MethodGet, "/api/v1/fixtures/"+fxStr+"/lineup", "", nil)
	pd, _ := pub["data"].(map[string]any)
	if pd == nil || pd["published"] != true {
		t.Fatalf("published lineup not public: %v", pub)
	}
}

// TestHonorsCRUD covers text-only honors, image honors, certificates,
// publishing/unpublishing, validation and persistence for the honors feature.
func TestHonorsCRUD(t *testing.T) {
	r, db, email, password := newIntegrationServer(t)
	token := adminToken(t, r, email, password)
	created := []uint{}
	defer func() {
		for _, id := range created {
			db.Unscoped().Delete(&models.Honor{}, id)
		}
	}()

	mk := func(body map[string]any) uint {
		code, out := doJSON(t, r, http.MethodPost, "/api/v1/admin/honors", token, body)
		if code != http.StatusOK {
			t.Fatalf("create honor = %d (%v)", code, out)
		}
		d, _ := out["data"].(map[string]any)
		id := uint(d["id"].(float64))
		created = append(created, id)
		return id
	}

	// 1. Text-only club achievement.
	textID := mk(map[string]any{"recordType": models.HonorRecordTypeClubAchievement, "title": "League Champions", "description": "Won the league", "category": "Championship", "year": 2020, "published": true})
	// 2. Club achievement with a trophy image.
	imgID := mk(map[string]any{"recordType": models.HonorRecordTypeClubAchievement, "title": "Cup Winners", "imageUrl": "/uploads/trophy.jpg", "category": "Trophy", "winnerName": "Gaashaan FC", "winnerType": "Team", "published": true})
	// 3. Award winner with a certificate.
	certID := mk(map[string]any{"recordType": models.HonorRecordTypeAwardWinner, "title": "Coaching Certificate", "category": "Certificate", "certificateImageUrl": "/uploads/cert.png", "certificateTitle": "UEFA A", "issuingOrganization": "FA", "winnerName": "Coach X", "winnerType": "Coach", "year": 2021, "published": true})
	unclassifiedID := mk(map[string]any{"title": "Needs review", "description": "Classification not known", "published": false})

	// Each type filter is independent and preserves the published-only public rule.
	_, winners := doJSON(t, r, http.MethodGet, "/api/v1/honors?recordType=award_winner", "", nil)
	winnerRows, _ := winners["data"].([]any)
	if !containsHonorID(winnerRows, certID) || containsHonorID(winnerRows, textID) || containsHonorID(winnerRows, imgID) {
		t.Fatalf("award-winner filter returned the wrong records: %v", winnerRows)
	}
	_, achievements := doJSON(t, r, http.MethodGet, "/api/v1/honors?recordType=club_achievement", "", nil)
	achievementRows, _ := achievements["data"].([]any)
	if !containsHonorID(achievementRows, textID) || !containsHonorID(achievementRows, imgID) || containsHonorID(achievementRows, certID) {
		t.Fatalf("club-achievement filter returned the wrong records: %v", achievementRows)
	}
	_, reviewQueue := doJSON(t, r, http.MethodGet, "/api/v1/admin/honors?recordType=unclassified", token, nil)
	reviewRows, _ := reviewQueue["data"].([]any)
	if !containsHonorID(reviewRows, unclassifiedID) {
		t.Fatalf("unclassified admin filter omitted the review record: %v", reviewRows)
	}
	_, publicReviewQueue := doJSON(t, r, http.MethodGet, "/api/v1/honors?recordType=unclassified", "", nil)
	publicReviewRows, _ := publicReviewQueue["data"].([]any)
	if containsHonorID(publicReviewRows, unclassifiedID) {
		t.Fatal("unpublished unclassified honor was visible publicly")
	}
	code, _ := doJSON(t, r, http.MethodGet, "/api/v1/honors?recordType=invalid", "", nil)
	if code != http.StatusBadRequest {
		t.Fatalf("invalid record-type filter status = %d, want 400", code)
	}
	code, _ = doJSON(t, r, http.MethodPost, "/api/v1/admin/honors", token, map[string]any{
		"title": "Invalid type", "recordType": "not-a-type",
	})
	if code != http.StatusBadRequest {
		t.Fatalf("invalid record type status = %d, want 400", code)
	}

	// Public list returns published honors.
	_, list := doJSON(t, r, http.MethodGet, "/api/v1/honors", "", nil)
	arr, _ := list["data"].([]any)
	if len(arr) < 3 {
		t.Fatalf("expected >=3 public honors, got %d", len(arr))
	}

	// Public get by id.
	code, got := doJSON(t, r, http.MethodGet, "/api/v1/honors/"+strconv.FormatUint(uint64(certID), 10), "", nil)
	if code != http.StatusOK || got["data"] == nil {
		t.Fatalf("get honor = %d (%v)", code, got)
	}

	// Unpublish the image honor -> hidden publicly.
	code, _ = doJSON(t, r, http.MethodPatch, "/api/v1/admin/honors/"+strconv.FormatUint(uint64(imgID), 10), token, map[string]any{
		"recordType": models.HonorRecordTypeClubAchievement, "title": "Cup Winners", "imageUrl": "/uploads/trophy2.jpg", "category": "Trophy", "published": false,
	})
	if code != http.StatusOK {
		t.Fatalf("unpublish = %d", code)
	}
	code, _ = doJSON(t, r, http.MethodGet, "/api/v1/honors/"+strconv.FormatUint(uint64(imgID), 10), "", nil)
	if code != http.StatusNotFound {
		t.Fatalf("unpublished honor status = %d, want 404", code)
	}
	var stored models.Honor
	db.First(&stored, imgID)
	if stored.ImageURL != "/uploads/trophy2.jpg" {
		t.Fatalf("image not replaced: %q", stored.ImageURL)
	}
	if stored.RecordType != models.HonorRecordTypeClubAchievement {
		t.Fatalf("record type changed unexpectedly: %q", stored.RecordType)
	}

	code, _ = doJSON(t, r, http.MethodPatch, "/api/v1/admin/honors/"+strconv.FormatUint(uint64(unclassifiedID), 10), token, map[string]any{
		"title": "Needs review", "description": "Classification not known", "recordType": models.HonorRecordTypeAwardWinner,
	})
	if code != http.StatusOK {
		t.Fatalf("classify record for award-winner section = %d", code)
	}
	code, deleted := doJSON(t, r, http.MethodDelete, "/api/v1/admin/honors/"+strconv.FormatUint(uint64(textID), 10), token, nil)
	if code != http.StatusNoContent {
		t.Fatalf("delete club achievement = %d (%v)", code, deleted)
	}
	code, deleted = doJSON(t, r, http.MethodDelete, "/api/v1/admin/honors/"+strconv.FormatUint(uint64(certID), 10), token, nil)
	if code != http.StatusNoContent {
		t.Fatalf("delete award winner = %d (%v)", code, deleted)
	}

	// Invalid: published with no description and no image.
	code, _ = doJSON(t, r, http.MethodPost, "/api/v1/admin/honors", token, map[string]any{
		"title": "Empty", "published": true,
	})
	if code != http.StatusBadRequest {
		t.Fatalf("invalid honor status = %d, want 400", code)
	}

}

func TestLegacyHonorClassificationPreservesRecord(t *testing.T) {
	_, db, _, _ := newIntegrationServer(t)
	legacy := models.Honor{
		RecordType:  models.HonorRecordTypeUnclassified,
		Title:       "League winners 2022/2023",
		Category:    "Trophy",
		WinnerType:  "Team",
		Competition: "league",
		Year:        intPointer(2018),
		ImageURL:    "/uploads/legacy-trophy.jpg",
	}
	if err := db.Select("*").Create(&legacy).Error; err != nil {
		t.Fatalf("create legacy honor: %v", err)
	}
	defer db.Unscoped().Delete(&models.Honor{}, legacy.ID)

	if err := database.Migrate(db); err != nil {
		t.Fatalf("rerun additive migration: %v", err)
	}
	var stored models.Honor
	if err := db.First(&stored, legacy.ID).Error; err != nil {
		t.Fatalf("load legacy honor: %v", err)
	}
	if stored.RecordType != models.HonorRecordTypeClubAchievement {
		t.Fatalf("legacy record type = %q, want club achievement", stored.RecordType)
	}
	if stored.ID != legacy.ID || stored.ImageURL != legacy.ImageURL || stored.Title != legacy.Title {
		t.Fatalf("legacy record identity or media changed: before=%+v after=%+v", legacy, stored)
	}

	uncertain := models.Honor{
		RecordType: models.HonorRecordTypeUnclassified,
		Title:      "Club recognition",
		Category:   "Recognition",
		WinnerType: "Team",
		ImageURL:   "/uploads/review.jpg",
	}
	if err := db.Select("*").Create(&uncertain).Error; err != nil {
		t.Fatalf("create uncertain honor: %v", err)
	}
	defer db.Unscoped().Delete(&models.Honor{}, uncertain.ID)
	if err := database.Migrate(db); err != nil {
		t.Fatalf("rerun migration for uncertain honor: %v", err)
	}
	if err := db.First(&uncertain, uncertain.ID).Error; err != nil {
		t.Fatalf("load uncertain honor: %v", err)
	}
	if uncertain.RecordType != models.HonorRecordTypeUnclassified {
		t.Fatalf("uncertain record type = %q, want unclassified", uncertain.RecordType)
	}
}

func intPointer(value int) *int { return &value }

func containsHonorID(rows []any, id uint) bool {
	for _, row := range rows {
		record, ok := row.(map[string]any)
		if !ok {
			continue
		}
		if int64(record["id"].(float64)) == int64(id) {
			return true
		}
	}
	return false
}

func TestComputeState(t *testing.T) {
	now := time.Now()
	cases := []struct {
		name, wantStatus, wantPeriod string
		f                            models.Fixture
	}{
		{"before kickoff", "upcoming", "", models.Fixture{Kickoff: now.Add(time.Minute), Status: "upcoming"}},
		{"just started", "live", "1H", models.Fixture{Kickoff: now.Add(-2 * time.Minute), Status: "upcoming"}},
		{"full time", "completed", "FT", models.Fixture{Kickoff: now.Add(-2 * time.Hour), Status: "live"}},
		{"paused frozen", "live", "1H", models.Fixture{Kickoff: now.Add(-30 * time.Minute), Status: "live", Paused: true, PausedAt: now.Add(-5 * time.Minute)}},
		{"manual frozen", "upcoming", "", models.Fixture{Kickoff: now.Add(-2 * time.Hour), Status: "upcoming", StatusManual: true}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s, p := computeState(tc.f, now)
			if s != tc.wantStatus || p != tc.wantPeriod {
				t.Fatalf("got %s/%s, want %s/%s", s, p, tc.wantStatus, tc.wantPeriod)
			}
		})
	}
}

func TestLifecycleReconcile(t *testing.T) {
	_, db, email, password := newIntegrationServer(t)
	_ = email
	_ = password
	now := time.Now()
	mk := func(status string, kickoff time.Time, published, manual bool) models.Fixture {
		f := models.Fixture{HomeTeam: "A", AwayTeam: "B", Status: status, Kickoff: kickoff, Published: published, StatusManual: manual}
		if err := db.Create(&f).Error; err != nil {
			t.Fatalf("create fixture: %v", err)
		}
		return f
	}
	past := mk("upcoming", now.Add(-2*time.Minute), true, false)   // -> live
	future := mk("upcoming", now.Add(time.Hour), true, false)      // stays upcoming
	unpub := mk("upcoming", now.Add(-2*time.Minute), false, false) // unpublished, stays upcoming
	manual := mk("upcoming", now.Add(-2*time.Hour), true, true)    // manual, stays upcoming
	done := mk("live", now.Add(-2*time.Hour), true, false)         // -> completed
	defer func() {
		for _, f := range []models.Fixture{past, future, unpub, manual, done} {
			db.Unscoped().Delete(&models.Fixture{}, f.ID)
		}
	}()

	Reconcile(db)

	var got models.Fixture
	read := func(id uint) models.Fixture {
		got = models.Fixture{}
		if err := db.First(&got, id).Error; err != nil {
			t.Fatalf("reload fixture %d: %v", id, err)
		}
		return got
	}
	if g := read(past.ID); g.Status != "live" {
		t.Fatalf("past fixture status = %q, want live", g.Status)
	}
	if g := read(future.ID); g.Status != "upcoming" {
		t.Fatalf("future fixture status = %q, want upcoming", g.Status)
	}
	if g := read(unpub.ID); g.Status != "upcoming" {
		t.Fatalf("unpublished fixture status = %q, want upcoming", g.Status)
	}
	if g := read(manual.ID); g.Status != "upcoming" {
		t.Fatalf("manual fixture status = %q, want upcoming (not overwritten)", g.Status)
	}
	if g := read(done.ID); g.Status != "completed" {
		t.Fatalf("done fixture status = %q, want completed", g.Status)
	}
}

func TestBothTeamLineups(t *testing.T) {
	r, db, email, password := newIntegrationServer(t)
	token := adminToken(t, r, email, password)

	var fx models.Fixture
	fx = models.Fixture{HomeTeam: "ZZ Home", AwayTeam: "ZZ Away", Status: "upcoming", Kickoff: time.Now().Add(time.Hour), Published: true}
	if err := db.Create(&fx).Error; err != nil {
		t.Fatalf("create fixture: %v", err)
	}
	defer func() {
		db.Unscoped().Where("fixture_id = ?", fx.ID).Delete(&models.Lineup{})
		db.Unscoped().Delete(&models.Fixture{}, fx.ID)
	}()
	fxStr := strconv.FormatUint(uint64(fx.ID), 10)

	var players []models.Player
	db.Where("published = ?", true).Order("id ASC").Limit(11).Find(&players)
	if len(players) < 11 {
		t.Skip("need 11 published players for home lineup")
	}
	home := make([]map[string]any, 0, 11)
	for i, p := range players {
		home = append(home, map[string]any{"playerId": p.ID, "name": p.Name, "number": p.Number, "slot": "MID", "x": 10 + i*8, "y": 50, "captain": i == 0})
	}
	away := make([]map[string]any, 0, 11)
	for i := 0; i < 11; i++ {
		away = append(away, map[string]any{"playerId": 0, "name": "Opponent " + strconv.Itoa(i), "number": i + 1, "slot": "MID", "x": 10 + i*8, "y": 50, "captain": i == 0})
	}

	code, out := doJSON(t, r, http.MethodPut, "/api/v1/admin/fixtures/"+fxStr+"/lineup?side=home", token, map[string]any{"formation": "4-3-3", "starters": home, "substitutes": []any{}, "published": true})
	if code != http.StatusOK {
		t.Fatalf("save home lineup = %d (%v)", code, out)
	}
	code, out = doJSON(t, r, http.MethodPut, "/api/v1/admin/fixtures/"+fxStr+"/lineup?side=away", token, map[string]any{"formation": "4-4-2", "starters": away, "substitutes": []any{}, "published": true})
	if code != http.StatusOK {
		t.Fatalf("save away lineup = %d (%v)", code, out)
	}

	_, ph := doJSON(t, r, http.MethodGet, "/api/v1/fixtures/"+fxStr+"/lineup?side=home", "", nil)
	_, pa := doJSON(t, r, http.MethodGet, "/api/v1/fixtures/"+fxStr+"/lineup?side=away", "", nil)
	dh, _ := ph["data"].(map[string]any)
	da, _ := pa["data"].(map[string]any)
	if dh == nil || da == nil {
		t.Fatal("both sides must be public")
	}
	if dh["formation"] != "4-3-3" || da["formation"] != "4-4-2" {
		t.Fatalf("sides mixed: home=%v away=%v", dh["formation"], da["formation"])
	}
	hs, _ := dh["starters"].([]any)
	as, _ := da["starters"].([]any)
	if len(hs) != 11 || len(as) != 11 {
		t.Fatalf("starters home=%d away=%d", len(hs), len(as))
	}
}

// TestOverdueReconciliation exercises the full overdue-match matrix with isolated
// temporary fixtures and kickoffs relative to a controlled reference time. It
// never touches real club fixtures or lineups.
func TestOverdueReconciliation(t *testing.T) {
	r, db, email, password := newIntegrationServer(t)
	token := adminToken(t, r, email, password)
	now := time.Now()

	mk := func(status string, kickoff time.Time, published, manual bool) models.Fixture {
		f := models.Fixture{HomeTeam: "ZZ Home", AwayTeam: "ZZ Away", Status: status, Kickoff: kickoff, Published: published, StatusManual: manual}
		if err := db.Create(&f).Error; err != nil {
			t.Fatalf("create fixture: %v", err)
		}
		return f
	}
	future := mk("upcoming", now.Add(time.Hour), true, false)      // 1. stays upcoming
	kicked := mk("upcoming", now.Add(-2*time.Minute), true, false) // 2. -> live
	ended := mk("upcoming", now.Add(-2*time.Hour), true, false)    // 3. -> completed (105m full)
	overdue := mk("upcoming", now.Add(-72*time.Hour), true, false) // 4. days overdue -> completed
	unpub := mk("upcoming", now.Add(-72*time.Hour), false, false)  // 7. unpublished overdue, never promoted
	// 8. overdue with a real score and both lineups to prove they survive.
	scored := mk("upcoming", now.Add(-72*time.Hour), true, false)
	defer func() {
		for _, f := range []models.Fixture{future, kicked, ended, overdue, unpub, scored} {
			db.Unscoped().Where("fixture_id = ?", f.ID).Delete(&models.Lineup{})
			db.Unscoped().Delete(&models.Fixture{}, f.ID)
		}
	}()

	// Seed a score and both lineups on the scored fixture via the admin API.
	home, away := 2, 1
	db.Model(&models.Fixture{}).Where("id = ?", scored.ID).Updates(map[string]any{"home_score": home, "away_score": away})
	var players []models.Player
	db.Where("published = ?", true).Order("id ASC").Limit(11).Find(&players)
	if len(players) == 11 {
		hs := make([]map[string]any, 0, 11)
		for i, p := range players {
			hs = append(hs, map[string]any{"playerId": p.ID, "name": p.Name, "number": p.Number, "slot": "MID", "x": 10 + i*8, "y": 50, "captain": i == 0})
		}
		as := make([]map[string]any, 0, 11)
		for i := 0; i < 11; i++ {
			as = append(as, map[string]any{"playerId": 0, "name": "Opp " + strconv.Itoa(i), "number": i + 1, "slot": "MID", "x": 10 + i*8, "y": 50, "captain": i == 0})
		}
		scoredStr := strconv.FormatUint(uint64(scored.ID), 10)
		if code, out := doJSON(t, r, http.MethodPut, "/api/v1/admin/fixtures/"+scoredStr+"/lineup?side=home", token, map[string]any{"formation": "4-3-3", "starters": hs, "substitutes": []any{}, "published": true}); code != http.StatusOK {
			t.Fatalf("seed home lineup = %d (%v)", code, out)
		}
		if code, out := doJSON(t, r, http.MethodPut, "/api/v1/admin/fixtures/"+scoredStr+"/lineup?side=away", token, map[string]any{"formation": "4-4-2", "starters": as, "substitutes": []any{}, "published": true}); code != http.StatusOK {
			t.Fatalf("seed away lineup = %d (%v)", code, out)
		}
	}

	// 5 & 6: manual Reopen / Complete must be respected by the scheduler.
	reopened := mk("completed", now.Add(-72*time.Hour), true, false)
	if code, _ := doJSON(t, r, http.MethodPost, "/api/v1/admin/fixtures/"+strconv.FormatUint(uint64(reopened.ID), 10)+"/reopen", token, nil); code != http.StatusOK {
		t.Fatalf("reopen = %d", code)
	}
	completed := mk("upcoming", now.Add(-2*time.Minute), true, false)
	if code, _ := doJSON(t, r, http.MethodPost, "/api/v1/admin/fixtures/"+strconv.FormatUint(uint64(completed.ID), 10)+"/complete", token, nil); code != http.StatusOK {
		t.Fatalf("complete = %d", code)
	}
	defer func() {
		for _, f := range []models.Fixture{reopened, completed} {
			db.Unscoped().Delete(&models.Fixture{}, f.ID)
		}
	}()

	// Run the scheduler reconciliation (as on startup / every tick).
	Reconcile(db)

	read := func(id uint) models.Fixture {
		var g models.Fixture
		if err := db.First(&g, id).Error; err != nil {
			t.Fatalf("reload %d: %v", id, err)
		}
		return g
	}
	assertStatus := func(name string, id uint, want string) {
		if g := read(id); g.Status != want {
			t.Fatalf("%s status = %q, want %q", name, g.Status, want)
		}
	}
	assertStatus("future", future.ID, "upcoming")
	assertStatus("kicked", kicked.ID, "live")
	assertStatus("ended", ended.ID, "completed")
	assertStatus("overdue", overdue.ID, "completed")
	assertStatus("unpublished-overdue", unpub.ID, "upcoming") // never auto-promoted
	assertStatus("scored-overdue", scored.ID, "completed")
	assertStatus("manual-reopen", reopened.ID, "upcoming")
	assertStatus("manual-complete", completed.ID, "completed")

	// 5. Scores preserved on the auto-completed overdue fixture (never invented).
	var sc models.Fixture
	db.First(&sc, scored.ID)
	if sc.HomeScore == nil || sc.AwayScore == nil || *sc.HomeScore != home || *sc.AwayScore != away {
		t.Fatalf("scores changed: got %v-%v, want %d-%d", sc.HomeScore, sc.AwayScore, home, away)
	}

	// 6. Both lineups preserved unchanged after auto-completion.
	scoredStr := strconv.FormatUint(uint64(scored.ID), 10)
	_, ph := doJSON(t, r, http.MethodGet, "/api/v1/fixtures/"+scoredStr+"/lineup?side=home", "", nil)
	_, pa := doJSON(t, r, http.MethodGet, "/api/v1/fixtures/"+scoredStr+"/lineup?side=away", "", nil)
	dh, _ := ph["data"].(map[string]any)
	da, _ := pa["data"].(map[string]any)
	if dh == nil || da == nil || dh["formation"] != "4-3-3" || da["formation"] != "4-4-2" {
		t.Fatalf("lineups not preserved: home=%v away=%v", dh, da)
	}

	// 4 & 7. Public visibility: completed appears in results, unpublished never.
	_, pub := doJSON(t, r, http.MethodGet, "/api/v1/fixtures?status=completed&limit=200", "", nil)
	list, _ := pub["data"].([]any)
	ids := map[float64]bool{}
	for _, it := range list {
		if m, ok := it.(map[string]any); ok {
			if idf, ok := m["id"].(float64); ok {
				ids[idf] = true
			}
		}
	}
	if !ids[float64(scored.ID)] || !ids[float64(overdue.ID)] {
		t.Fatal("auto-completed overdue fixtures must appear in public results")
	}
	if ids[float64(unpub.ID)] {
		t.Fatal("unpublished fixture must never appear publicly")
	}
}
