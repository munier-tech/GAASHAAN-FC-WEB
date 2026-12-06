package api

import (
	"testing"
	"time"

	"gaashaan/backend/internal/models"
)

func at(min int) time.Time { return time.Date(2026, 12, 6, 12, 0, 0, 0, time.UTC).Add(time.Duration(min) * time.Minute) }

func ptrTime(t time.Time) *time.Time { return &t }

// explicit-end fixture: kickoff 12:00, end 14:00 (120 min span), 15 min half.
func explicitFixture(status string) models.Fixture {
	return models.Fixture{
		Kickoff: at(0), EndsAt: ptrTime(at(120)), Status: status,
		DurationMinutes: 90, HalfTimeMinutes: 15, Timezone: "Africa/Mogadishu",
	}
}

func TestComputeState_ExplicitEnd(t *testing.T) {
	cases := []struct {
		name       string
		fixture    models.Fixture
		now        time.Time
		wantStatus string
		wantPeriod string
	}{
		{"1 future start", explicitFixture("upcoming"), at(-1), "upcoming", ""},
		{"2 reaches kickoff", explicitFixture("upcoming"), at(0), "live", "1H"},
		{"mid first half", explicitFixture("live"), at(30), "live", "1H"},
		{"3 reaches end", explicitFixture("live"), at(120), "completed", "FT"},
		{"4 days overdue", explicitFixture("upcoming"), at(60*24*5), "completed", "FT"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			gotStatus, gotPeriod := computeState(tc.fixture, tc.now)
			if gotStatus != tc.wantStatus || gotPeriod != tc.wantPeriod {
				t.Fatalf("computeState = (%s,%s), want (%s,%s)", gotStatus, gotPeriod, tc.wantStatus, tc.wantPeriod)
			}
		})
	}
}

// Explicit end must win over the legacy calculated duration (90+15).
func TestComputeState_ExplicitEndOverridesDuration(t *testing.T) {
	f := explicitFixture("live")
	// Legacy full-time would be 105 min; explicit end is 120 min, so at 110 min
	// the legacy logic would say completed but the explicit end keeps it live.
	f.EndsAt = ptrTime(at(120))
	gotStatus, _ := computeState(f, at(110))
	if gotStatus != "live" {
		t.Fatalf("explicit end should keep match live at 110m, got %s", gotStatus)
	}
	// A short explicit end (30m) completes earlier than the 105m legacy end.
	f2 := explicitFixture("live")
	f2.EndsAt = ptrTime(at(30))
	if s, _ := computeState(f2, at(31)); s != "completed" {
		t.Fatalf("short explicit end should complete at 31m, got %s", s)
	}
}

func TestComputeState_LegacyFallback(t *testing.T) {
	// No EndsAt -> legacy 90+15 = 105 min.
	f := models.Fixture{Kickoff: at(0), Status: "upcoming"}
	if s, _ := computeState(f, at(-1)); s != "upcoming" {
		t.Fatalf("legacy before kickoff = %s", s)
	}
	if s, _ := computeState(f, at(10)); s != "live" {
		t.Fatalf("legacy at 10m = %s", s)
	}
	if s, p := computeState(f, at(106)); s != "completed" || p != "FT" {
		t.Fatalf("legacy at 106m = (%s,%s)", s, p)
	}
}

func TestComputeState_ManualOverrides(t *testing.T) {
	// 5 manual reopen -> stays upcoming regardless of time.
	reopen := explicitFixture("upcoming")
	reopen.StatusManual = true
	if s, _ := computeState(reopen, at(200)); s != "upcoming" {
		t.Fatalf("manual reopen = %s, want upcoming", s)
	}
	// 6 manual pause -> stays live (frozen), even past end.
	pause := explicitFixture("live")
	pause.StatusManual = true
	pause.Paused = true
	pause.PausedAt = at(30)
	if s, _ := computeState(pause, at(300)); s != "live" {
		t.Fatalf("manual pause = %s, want live", s)
	}
	// 8 manual complete -> stays completed.
	comp := explicitFixture("completed")
	comp.StatusManual = true
	comp.Period = "FT"
	if s, p := computeState(comp, at(0)); s != "completed" || p != "FT" {
		t.Fatalf("manual complete = (%s,%s)", s, p)
	}
	// 7 manual resume clears manual -> lifecycle continues (live before end).
	resume := explicitFixture("live")
	resume.StatusManual = false
	resume.TimeShiftSeconds = 600
	if s, _ := computeState(resume, at(40)); s != "live" {
		t.Fatalf("resumed match = %s, want live", s)
	}
}

func TestValidateFixtureTimes(t *testing.T) {
	if msg := validateFixtureTimes(at(0), nil); msg != "" {
		t.Fatalf("nil end should be allowed (legacy), got %q", msg)
	}
	if msg := validateFixtureTimes(at(120), ptrTime(at(120))); msg == "" {
		t.Fatal("end == kickoff should be rejected")
	}
	if msg := validateFixtureTimes(at(120), ptrTime(at(60))); msg == "" {
		t.Fatal("end before kickoff should be rejected (case 10)")
	}
	if msg := validateFixtureTimes(at(60), ptrTime(at(120))); msg != "" {
		t.Fatalf("valid range rejected: %q", msg)
	}
	if msg := validateFixtureTimes(time.Time{}, ptrTime(at(120))); msg == "" {
		t.Fatal("zero kickoff should be rejected")
	}
}

func TestEffectiveTimezoneDefault(t *testing.T) {
	if got := EffectiveTimezone(models.Fixture{}); got != DefaultClubTimezone {
		t.Fatalf("default tz = %q", got)
	}
	if got := EffectiveTimezone(models.Fixture{Timezone: "Europe/London"}); got != "Europe/London" {
		t.Fatalf("explicit tz = %q", got)
	}
	if !NeedsReview(models.Fixture{}) {
		t.Fatal("nil end should need review")
	}
	if NeedsReview(explicitFixture("upcoming")) {
		t.Fatal("explicit end should not need review")
	}
}