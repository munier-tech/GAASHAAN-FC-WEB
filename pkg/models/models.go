package models

import (
	"gorm.io/datatypes"
	"gorm.io/gorm"
	"time"
)

// BaseModel keeps GORM timestamps and soft deletes while exposing stable
// lower-camel JSON names to the React API clients.
type BaseModel struct {
	ID        uint           `json:"id" gorm:"primaryKey"`
	CreatedAt time.Time      `json:"createdAt"`
	UpdatedAt time.Time      `json:"updatedAt"`
	DeletedAt gorm.DeletedAt `json:"-" gorm:"index"`
}

type User struct {
	BaseModel
	Name         string `json:"name" gorm:"size:120;not null"`
	Email        string `json:"email" gorm:"size:254;uniqueIndex;not null"`
	PasswordHash string `json:"-" gorm:"not null"`
	Role         string `json:"role" gorm:"size:30;not null;default:admin"`
	Active       bool   `json:"active" gorm:"default:true"`
}

type Player struct {
	BaseModel
	Name         string         `json:"name" gorm:"size:160;not null"`
	Slug         string         `json:"slug" gorm:"size:180;uniqueIndex;not null"`
	PhotoURL     string         `json:"photoUrl"`
	Number       *int           `json:"number" gorm:"index"`
	Position     string         `json:"position" gorm:"size:40;not null"`
	Nationality  string         `json:"nationality"`
	Biography    string         `json:"biography" gorm:"type:text"`
	Featured     bool           `json:"featured"`
	Published    bool           `json:"published" gorm:"index"`
	CustomFields datatypes.JSON `json:"customFields" gorm:"type:jsonb"`
}

type Team struct {
	BaseModel
	Name     string `json:"name" gorm:"size:160;uniqueIndex;not null"`
	CrestURL string `json:"crestUrl"`
	Region   string `json:"region"`
	Website  string `json:"website"`
	Active   bool   `json:"active" gorm:"default:true"`
}

type Competition struct {
	BaseModel
	Name   string `json:"name" gorm:"size:160;uniqueIndex;not null"`
	Season string `json:"season" gorm:"size:40"`
	Active bool   `json:"active" gorm:"default:true"`
}

type Venue struct {
	BaseModel
	Name        string `json:"name" gorm:"size:160;not null"`
	City        string `json:"city" gorm:"size:100"`
	Description string `json:"description" gorm:"type:text"`
}

type Fixture struct {
	BaseModel
	HomeTeam     string    `json:"homeTeam" gorm:"size:160;not null"`
	AwayTeam     string    `json:"awayTeam" gorm:"size:160;not null"`
	HomeCrestURL string    `json:"homeCrestUrl"`
	AwayCrestURL string    `json:"awayCrestUrl"`
	PosterURL    string    `json:"posterUrl"`
	Kickoff      time.Time `json:"kickoff" gorm:"index"`
	// EndsAt is the explicitly configured match end (full-time) instant, stored
	// in UTC. A nil value means the fixture predates end-time management; the
	// lifecycle then falls back to the legacy Kickoff+duration calculation and
	// the fixture is flagged for administrator review. An explicit EndsAt always
	// wins over the calculated duration.
	EndsAt    *time.Time `json:"endsAt" gorm:"index"`
	Timezone  string     `json:"timezone" gorm:"size:64"` // IANA zone for public display; "" => club default
	Venue     string     `json:"venue"`
	Competition string   `json:"competition"`
	Status      string   `json:"status" gorm:"size:30;not null;default:upcoming;index"`
	HomeScore   *int     `json:"homeScore"`
	AwayScore   *int     `json:"awayScore"`
	Report      string   `json:"report" gorm:"type:text"`
	Published   bool     `json:"published" gorm:"index"`

	// Automatic lifecycle. The scheduler transitions upcoming -> live -> completed
	// using Kickoff plus these durations; StatusManual freezes automatic changes so
	// administrators can correct mistakes without being overwritten.
	Period           string    `json:"period" gorm:"size:8"` // "", 1H, HT, 2H, FT
	DurationMinutes  int       `json:"durationMinutes"`      // 0 => global default (90)
	HalfTimeMinutes  int       `json:"halfTimeMinutes"`      // 0 => global default (15)
	Paused           bool      `json:"paused"`
	PausedAt         time.Time `json:"pausedAt"`
	TimeShiftSeconds int64     `json:"timeShiftSeconds"` // accumulated pause shift added to kickoff
	StatusManual     bool      `json:"statusManual" gorm:"index"`
	StatusChangedAt  time.Time `json:"statusChangedAt"`
}

type NewsArticle struct {
	BaseModel
	Headline     string         `json:"headline" gorm:"size:240;not null"`
	Slug         string         `json:"slug" gorm:"size:260;uniqueIndex;not null"`
	ImageURL     string         `json:"imageUrl"`
	Summary      string         `json:"summary" gorm:"size:600"`
	Content      string         `json:"content" gorm:"type:text"`
	Category     string         `json:"category" gorm:"size:80"`
	Source       string         `json:"source"`
	SourceURL    string         `json:"sourceUrl"`
	Status       string         `json:"status" gorm:"size:20;not null;default:draft;index"`
	Featured     bool           `json:"featured"`
	PublishedAt  *time.Time     `json:"publishedAt"`
	CustomFields datatypes.JSON `json:"customFields" gorm:"type:jsonb"`
}

type NewsCategory struct {
	BaseModel
	Name string `json:"name" gorm:"size:100;uniqueIndex;not null"`
	Slug string `json:"slug" gorm:"size:120;uniqueIndex;not null"`
}

type NewsSource struct {
	BaseModel
	Name    string `json:"name" gorm:"size:180;not null"`
	FeedURL string `json:"feedUrl" gorm:"size:1000"`
	SiteURL string `json:"siteUrl" gorm:"size:1000"`
	Enabled bool   `json:"enabled" gorm:"default:false"`
}

type ClubHistorySection struct {
	BaseModel
	Title            string         `json:"title" gorm:"size:240;not null"`
	Body             string         `json:"body" gorm:"type:text"`
	ImageURL         string         `json:"imageUrl"`
	AdditionalImages datatypes.JSON `json:"additionalImages" gorm:"type:jsonb"`
	DisplayOrder     int            `json:"displayOrder" gorm:"index"`
	Published        bool           `json:"published" gorm:"index"`
	CustomFields     datatypes.JSON `json:"customFields" gorm:"type:jsonb"`
}

type Sponsor struct {
	BaseModel
	Name         string `json:"name" gorm:"size:180;not null"`
	LogoURL      string `json:"logoUrl"`
	WebsiteURL   string `json:"websiteUrl"`
	Description  string `json:"description" gorm:"type:text"`
	DisplayOrder int    `json:"displayOrder" gorm:"index"`
	Active       bool   `json:"active" gorm:"index"`
}

const (
	HonorRecordTypeAwardWinner     = "award_winner"
	HonorRecordTypeClubAchievement = "club_achievement"
	HonorRecordTypeUnclassified    = "unclassified"
)

// Honor is a club honor, trophy, award, recognition or certificate. Both the
// main image and the certificate image are optional; text fields carry the
// historical detail. Published honors appear on the public /honors page.
type Honor struct {
	BaseModel
	RecordType             string     `json:"recordType" gorm:"size:30;not null;default:unclassified;index"`
	Title                  string     `json:"title" gorm:"size:240;not null"`
	Description            string     `json:"description" gorm:"type:text"`
	Category               string     `json:"category" gorm:"size:40;index"`
	WinnerName             string     `json:"winnerName" gorm:"size:180"`
	WinnerType             string     `json:"winnerType" gorm:"size:40"`
	PlayerID               *uint      `json:"playerId" gorm:"index"`
	Competition            string     `json:"competition" gorm:"size:180"`
	Year                   *int       `json:"year" gorm:"index"`
	AwardDate              *time.Time `json:"awardDate"`
	ImageURL               string     `json:"imageUrl"`
	CertificateImageURL    string     `json:"certificateImageUrl"`
	CertificateTitle       string     `json:"certificateTitle" gorm:"size:240"`
	CertificateDescription string     `json:"certificateDescription" gorm:"type:text"`
	IssuingOrganization    string     `json:"issuingOrganization" gorm:"size:180"`
	DisplayOrder           int        `json:"displayOrder" gorm:"index"`
	Published              bool       `json:"published" gorm:"index"`
}

// RefreshToken stores a hashed rotating refresh token so it can be revoked on
// logout and rotated on each use. The raw token is never stored.
type RefreshToken struct {
	BaseModel
	UserID    uint      `json:"userId" gorm:"index;not null"`
	TokenHash string    `json:"-" gorm:"size:128;uniqueIndex;not null"`
	ExpiresAt time.Time `json:"expiresAt" gorm:"index"`
}

// Lineup is the per-fixture match lineup. Starters holds exactly 11 slot
// objects ({playerId, name, number, slot, x, y, captain}); Substitutes holds
// bench players. Stored as JSON so the formation layout is preserved.
type Lineup struct {
	BaseModel
	FixtureID   uint           `json:"fixtureId" gorm:"uniqueIndex:idx_lineups_fixture_side"`
	Side        string         `json:"side" gorm:"size:8;uniqueIndex:idx_lineups_fixture_side;default:home"`
	Formation   string         `json:"formation" gorm:"size:10;not null"`
	Starters    datatypes.JSON `json:"starters"`
	Substitutes datatypes.JSON `json:"substitutes"`
	Published   bool           `json:"published" gorm:"index"`
}

type Media struct {
	BaseModel
	URL         string `json:"url" gorm:"size:1200;not null"`
	Filename    string `json:"filename" gorm:"size:255;not null"`
	ContentType string `json:"contentType" gorm:"size:100"`
	SizeBytes   int64  `json:"sizeBytes"`
	AltText     string `json:"altText"`
	UploadedBy  uint   `json:"uploadedBy" gorm:"index"`
}

type CustomFieldDefinition struct {
	BaseModel
	Entity       string         `json:"entity" gorm:"size:80;not null;uniqueIndex:entity_field"`
	FieldName    string         `json:"fieldName" gorm:"size:80;not null;uniqueIndex:entity_field"`
	Label        string         `json:"label" gorm:"size:120;not null"`
	FieldType    string         `json:"fieldType" gorm:"size:30;not null"`
	Required     bool           `json:"required"`
	DefaultValue string         `json:"defaultValue"`
	Options      datatypes.JSON `json:"options" gorm:"type:jsonb"`
	DisplayOrder int            `json:"displayOrder"`
	Public       bool           `json:"public"`
}

type WebsiteSection struct {
	BaseModel
	Key          string         `json:"key" gorm:"size:100;uniqueIndex;not null"`
	Title        string         `json:"title" gorm:"size:180"`
	Enabled      bool           `json:"enabled" gorm:"default:true"`
	DisplayOrder int            `json:"displayOrder" gorm:"index"`
	Settings     datatypes.JSON `json:"settings" gorm:"type:jsonb"`
}

type Transfer struct {
	BaseModel
	PlayerName     string     `json:"playerName" gorm:"size:160;not null"`
	PreviousClub   string     `json:"previousClub"`
	NewClub        string     `json:"newClub"`
	Kind           string     `json:"kind" gorm:"size:40"`
	TransferDate   *time.Time `json:"transferDate"`
	PhotoURL       string     `json:"photoUrl"`
	Description    string     `json:"description" gorm:"type:text"`
	PublicApproved bool       `json:"publicApproved" gorm:"index"`
	PrivateNotes   string     `json:"-" gorm:"type:text"`
}

type ClubSettings struct {
	BaseModel
	Name             string         `json:"name" gorm:"size:160;not null"`
	Description      string         `json:"description" gorm:"type:text"`
	Slogan           string         `json:"slogan"`
	LogoURL          string         `json:"logoUrl"`
	FaviconURL       string         `json:"faviconUrl"`
	HeroImageURL     string         `json:"heroImageUrl"`
	PrimaryColor     string         `json:"primaryColor"`
	AccentColor      string         `json:"accentColor"`
	ContactEmail     string         `json:"contactEmail"`
	ContactPhone     string         `json:"contactPhone"`
	Address          string         `json:"address"`
	FoundedYear      *int           `json:"foundedYear"`
	SquadSize        *int           `json:"squadSize"`
	Stadium          string         `json:"stadium"`
	AboutBody        string         `json:"aboutBody" gorm:"type:text"`
	AboutPublished   bool           `json:"aboutPublished" gorm:"index"`
	ContactIntro     string         `json:"contactIntro" gorm:"type:text"`
	ContactPublished bool           `json:"contactPublished" gorm:"index"`
	SocialLinks      datatypes.JSON `json:"socialLinks" gorm:"type:jsonb"`
}

type AuditLog struct {
	BaseModel
	UserID     uint   `json:"userId" gorm:"index"`
	Action     string `json:"action" gorm:"size:100;not null"`
	Resource   string `json:"resource" gorm:"size:100"`
	ResourceID string `json:"resourceId"`
}

type AdminActivityLog = AuditLog

// ContactMessage is a visitor-submitted enquiry from the public Contact Us page.
// Messages are stored but never auto-published; administrators review them via
// the club dashboard (no admin listing endpoint is added in this change).
type ContactMessage struct {
	BaseModel
	Name      string `json:"name" gorm:"size:160;not null"`
	Email     string `json:"email" gorm:"size:254;not null;index"`
	Subject   string `json:"subject" gorm:"size:200;not null"`
	Message   string `json:"message" gorm:"type:text;not null"`
	Read      bool   `json:"read" gorm:"index;default:false"`
	IPAddress string `json:"-" gorm:"size:45"` // server-side diagnostics only, never returned to clients
}
