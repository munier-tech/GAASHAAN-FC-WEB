package api

import (
	"net/http"
	"strings"
	"time"

	"gaashaan/backend/internal/models"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

const (
	defaultDuration  = 90 // minutes
	defaultHalfTime  = 15 // minutes
	reconcileEvery   = 10 * time.Second
	// DefaultClubTimezone is the IANA zone used for public display when a fixture
	// has no explicit timezone (legacy fixtures are backfilled to this on migrate).
	DefaultClubTimezone = "Africa/Mogadishu"
)

// EffectiveTimezone returns the fixture's IANA timezone, falling back to the
// club default when unset.
func EffectiveTimezone(f models.Fixture) string {
	if strings.TrimSpace(f.Timezone) != "" {
		return f.Timezone
	}
	return DefaultClubTimezone
}

// NeedsReview reports whether a fixture has no explicitly configured end time and
// therefore relies on the legacy duration fallback. Such fixtures are surfaced to
// administrators for review but are never auto-migrated.
func NeedsReview(f models.Fixture) bool { return f.EndsAt == nil }

// effectiveKickoff returns the scheduled kickoff shifted by any accumulated
// pause time so pauses do not consume match time.
func effectiveKickoff(f models.Fixture) time.Time {
	return f.Kickoff.Add(time.Duration(f.TimeShiftSeconds) * time.Second)
}

func durationMinutes(f models.Fixture) int {
	if f.DurationMinutes > 0 {
		return f.DurationMinutes
	}
	return defaultDuration
}

func halfTimeMinutes(f models.Fixture) int {
	if f.HalfTimeMinutes > 0 {
		return f.HalfTimeMinutes
	}
	return defaultHalfTime
}

// effectiveEnd returns the full-time instant and whether it was explicitly
// configured. An explicit EndsAt always wins; the pause shift is applied to it
// too so pausing never shortens the match. Legacy fixtures (EndsAt == nil) fall
// back to kickoff + duration + half-time.
func effectiveEnd(f models.Fixture, start time.Time) (time.Time, bool) {
	if f.EndsAt != nil {
		return f.EndsAt.Add(time.Duration(f.TimeShiftSeconds) * time.Second), true
	}
	return start.Add(time.Duration(durationMinutes(f)+halfTimeMinutes(f)) * time.Minute), false
}

// clockFromSpan maps elapsed seconds since kickoff to a match period and the
// displayed match-clock seconds (which freezes during half-time), given the
// total match length and half-time length in seconds. It generalizes the legacy
// fixed-duration mapping to an explicit end time.
func clockFromSpan(t, totalSecs, htSecs int64) (period string, clock int64, full bool) {
	if totalSecs < 0 {
		totalSecs = 0
	}
	if htSecs < 0 {
		htSecs = 0
	}
	if htSecs >= totalSecs {
		htSecs = 0
	}
	firstHalf := (totalSecs - htSecs) / 2
	htEnd := firstHalf + htSecs
	if t < 0 {
		t = 0
	}
	if t >= totalSecs {
		return "FT", totalSecs, true
	}
	if t < firstHalf {
		return "1H", t, false
	}
	if t < htEnd {
		return "HT", firstHalf, false
	}
	return "2H", t - htSecs, false
}

// computeState is the pure lifecycle function: given a fixture and "now" it
// returns the desired status and period. Manual overrides are never changed.
func computeState(f models.Fixture, now time.Time) (status, period string) {
	if f.StatusManual {
		return f.Status, f.Period
	}
	if f.Status == "completed" {
		return "completed", "FT"
	}
	start := effectiveKickoff(f)
	end, _ := effectiveEnd(f, start)
	totalSecs := int64(end.Sub(start).Seconds())
	htSecs := int64(halfTimeMinutes(f)) * 60

	// A paused live match freezes its clock at the pause instant.
	ref := now
	if f.Status == "live" && f.Paused {
		ref = f.PausedAt
	}

	t := int64(ref.Sub(start).Seconds())
	period, _, full := clockFromSpan(t, totalSecs, htSecs)

	if f.Status == "upcoming" {
		if full {
			return "completed", "FT"
		}
		if t < 0 {
			return "upcoming", ""
		}
		return "live", period
	}

	// status == live
	if full {
		return "completed", "FT"
	}
	return "live", period
}

// Reconcile transitions all published, non-manual upcoming/live fixtures to their
// correct status. Updates are guarded on the previous status so concurrent runs
// (multiple schedulers / restarts) never double-transition a fixture.
func Reconcile(db *gorm.DB) {
	now := time.Now()
	var fixtures []models.Fixture
	db.Where("published = ? AND status_manual = ? AND status IN ?", true, false, []string{"upcoming", "live"}).Find(&fixtures)
	for _, f := range fixtures {
		status, period := computeState(f, now)
		if status == f.Status && period == f.Period {
			continue
		}
		db.Model(&models.Fixture{}).
			Where("id = ? AND status = ? AND status_manual = ?", f.ID, f.Status, false).
			Updates(map[string]any{"status": status, "period": period, "status_changed_at": now})
	}
}

// fixtureAction applies an authorized manual lifecycle override. Manual actions
// set StatusManual so the scheduler never overwrites them; resume clears it so
// the automatic lifecycle continues from the adjusted clock.
func fixtureAction(db *gorm.DB, action string) gin.HandlerFunc {
	return func(c *gin.Context) {
		var f models.Fixture
		if db.First(&f, c.Param("id")).Error != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "fixture not found"})
			return
		}
		now := time.Now()
		updates := map[string]any{"status_manual": true, "status_changed_at": now}
		switch action {
		case "start":
			updates["status"] = "live"
			updates["period"] = "1H"
			updates["paused"] = false
		case "pause":
			if f.Status != "live" {
				c.JSON(http.StatusBadRequest, gin.H{"error": "only a live match can be paused"})
				return
			}
			updates["paused"] = true
			updates["paused_at"] = now
		case "resume":
			if f.Paused {
				shift := int64(now.Sub(f.PausedAt).Seconds())
				updates["time_shift_seconds"] = f.TimeShiftSeconds + shift
			}
			updates["paused"] = false
			updates["status_manual"] = false // let the scheduler continue
		case "complete":
			updates["status"] = "completed"
			updates["period"] = "FT"
			updates["paused"] = false
		case "reopen":
			updates["status"] = "upcoming"
			updates["period"] = ""
			updates["paused"] = false
			updates["time_shift_seconds"] = int64(0)
		default:
			c.JSON(http.StatusBadRequest, gin.H{"error": "unknown action"})
			return
		}
		db.Model(&models.Fixture{}).Where("id = ?", f.ID).Updates(updates)
		db.First(&f, f.ID)
		c.JSON(http.StatusOK, gin.H{"data": f})
	}
}

// StartScheduler reconciles immediately (covering restarts and missed ticks) and
// then reconciles periodically, independently of any browser activity.
func StartScheduler(db *gorm.DB) {
	Reconcile(db)
	go func() {
		ticker := time.NewTicker(reconcileEvery)
		defer ticker.Stop()
		for range ticker.C {
			Reconcile(db)
		}
	}()
}