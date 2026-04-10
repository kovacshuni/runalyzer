#!/bin/bash
set -e

# ── Colors ───────────────────────────────────────────────────────────────────
ORANGE='\033[38;5;208m'
BOLD='\033[1m'
DIM='\033[2m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
RED='\033[0;31m'
NC='\033[0m'

divider() { echo -e "${DIM}────────────────────────────────────────────────────────────${NC}"; }
step()    { echo -e "\n${BOLD}$1${NC}"; }
hint()    { echo -e "  ${DIM}$1${NC}"; }
ok()      { echo -e "  ${GREEN}✓${NC} $1"; }
warn()    { echo -e "  ${YELLOW}⚠${NC}  $1"; }
err()     { echo -e "  ${RED}✗${NC} $1"; }

require_value() {
  local prompt="$1"
  local value=""
  while [ -z "$value" ]; do
    read -rp "  $prompt: " value
    [ -z "$value" ] && warn "This field is required."
  done
  echo "$value"
}

# ── Header ───────────────────────────────────────────────────────────────────
echo ""
divider
echo -e "${ORANGE}${BOLD}  Runalyzer — Setup${NC}"
divider

# ── Node.js check ─────────────────────────────────────────────────────────
step "Checking requirements"

if ! command -v node &>/dev/null; then
  err "Node.js is not installed."
  hint "Install it from https://nodejs.org (LTS version recommended), then re-run this script."
  exit 1
fi
NODE_VER=$(node --version)
ok "Node.js $NODE_VER"

if ! command -v npm &>/dev/null; then
  err "npm is not installed (should come with Node.js)."
  exit 1
fi

# ── npm install ───────────────────────────────────────────────────────────
step "Installing dependencies"
npm install --silent
ok "Dependencies installed"

# ── .env setup ────────────────────────────────────────────────────────────
step "Environment configuration"

SKIP_ENV=false
if [ -f .env ]; then
  echo -e "\n  .env already exists."
  read -rp "  Reconfigure it? (y/N) " reconfigure
  [[ ! "$reconfigure" =~ ^[Yy]$ ]] && SKIP_ENV=true && ok "Keeping existing .env"
fi

if [ "$SKIP_ENV" = false ]; then
  echo ""

  # ── Strava ──
  echo -e "  ${BOLD}Strava credentials${NC}"
  hint "1. Go to strava.com/settings/api and create an app"
  hint "   (App name and website don't matter for personal use)"
  hint "2. Set 'Authorization Callback Domain' to: localhost"
  hint "3. Copy the Client ID and Client Secret shown on that page"
  echo ""

  STRAVA_CLIENT_ID=$(require_value "STRAVA_CLIENT_ID")
  STRAVA_CLIENT_SECRET=$(require_value "STRAVA_CLIENT_SECRET")

  # ── Gemini ──
  echo ""
  echo -e "  ${BOLD}Gemini API key${NC}"
  hint "1. Go to aistudio.google.com/app/apikey"
  hint "2. Log in with your Google account and click 'Create API key'"
  hint "⚠  Use AI Studio — NOT the Google Cloud Console."
  hint "   GCP keys have a free-tier quota of 0 and will get 429 errors."
  echo ""

  GEMINI_API_KEY=$(require_value "GEMINI_API_KEY")

  cat > .env <<EOF
STRAVA_CLIENT_ID=$STRAVA_CLIENT_ID
STRAVA_CLIENT_SECRET=$STRAVA_CLIENT_SECRET
STRAVA_REDIRECT_PORT=3000

GEMINI_API_KEY=$GEMINI_API_KEY
GEMINI_MODEL=gemini-2.5-flash-lite

DB_PATH=./data/runalyzer.db
EOF

  ok ".env written"
fi

# ── Strava auth ───────────────────────────────────────────────────────────
step "Strava authorization"

SKIP_AUTH=false
if [ -f "./data/runalyzer.db" ]; then
  echo -e "\n  Existing database found — Strava may already be connected."
  read -rp "  Re-run Strava authorization? (y/N) " reauth
  [[ ! "$reauth" =~ ^[Yy]$ ]] && SKIP_AUTH=true && ok "Skipping — using existing connection"
fi

if [ "$SKIP_AUTH" = false ]; then
  echo ""
  hint "This will open your browser. Authorize the app, then return here."
  echo ""
  npm run auth
  ok "Strava connected"
fi

# ── Sync ─────────────────────────────────────────────────────────────────
step "Sync activities"

echo ""
hint "Fetches your full run history from Strava."
hint "Full split/lap data is synced for the last 60 days."
hint "(You can re-sync any time with: npm run sync [days])"
echo ""
read -rp "  Sync now? (Y/n) " dosync

if [[ ! "$dosync" =~ ^[Nn]$ ]]; then
  npm run sync
  ok "Activities synced"
else
  warn "Skipped — run 'npm run sync' before starting to chat"
fi

# ── Start ─────────────────────────────────────────────────────────────────
echo ""
divider
ok "Setup complete — starting Runalyzer"
divider
echo ""

npm run dev
