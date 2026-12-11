#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
GENERATOR_DIR="${RECIPE_GENERATOR_DIR:-$(dirname "$ROOT")/recipe-generator}"
GENERATOR_URL="http://localhost:8787"

TMP_DIR=""
FRONTEND_LOG=""
GENERATOR_LOG=""
FRONTEND_STATUS_LOG=""
GENERATOR_STATUS_LOG=""
GENERATOR_STATE_FILE=""
STATUS_LOG=""
FRONTEND_PID=""
GENERATOR_PID=""
GENERATOR_SUP_PID=""

IS_TTY=0
COLOR=0
TRUECOLOR=0
UI_PINNED=0
UI_WIDTH=0
UI_COLS=0
HEADER_LINES=0
BANNER_COMPACT=0

BANNER=(
  '███████╗███╗   ███╗ █████╗ ██████╗ ████████╗    ██████╗  █████╗ ███╗   ██╗████████╗██████╗ ██╗   ██╗'
  '██╔════╝████╗ ████║██╔══██╗██╔══██╗╚══██╔══╝    ██╔══██╗██╔══██╗████╗  ██║╚══██╔══╝██╔══██╗╚██╗ ██╔╝'
  '███████╗██╔████╔██║███████║██████╔╝   ██║       ██████╔╝███████║██╔██╗ ██║   ██║   ██████╔╝ ╚████╔╝'
  '╚════██║██║╚██╔╝██║██╔══██║██╔══██╗   ██║       ██╔═══╝ ██╔══██║██║╚██╗██║   ██║   ██╔══██╗  ╚██╔╝'
  '███████║██║ ╚═╝ ██║██║  ██║██║  ██║   ██║       ██║     ██║  ██║██║ ╚████║   ██║   ██║  ██║   ██║'
  '╚══════╝╚═╝     ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝   ╚═╝       ╚═╝     ╚═╝  ╚═╝╚═╝  ╚═══╝   ╚═╝   ╚═╝  ╚═╝   ╚═╝'
)

SMART_RGB=('134;239;172' '74;222;128' '34;197;94' '22;163;74' '21;128;61' '22;101;52')
SMART_256=(121 120 46 34 28 22)
PANTRY_RGB=('253;230;138' '252;211;77' '251;191;36' '245;158;11' '217;119;6' '180;83;9')
PANTRY_256=(222 221 214 214 208 130)

color_init() {
  [[ -t 1 ]] && IS_TTY=1

  if ((IS_TTY)) && [[ "${TERM:-dumb}" != "dumb" && -z "${NO_COLOR:-}" ]]; then
    COLOR=1
  fi

  if ((COLOR)) && [[ "${COLORTERM:-}" == *truecolor* || "${COLORTERM:-}" == *24bit* ]]; then
    TRUECOLOR=1
  fi
}

paint_rgb() {
  if ((TRUECOLOR)); then
    printf '\033[38;2;%sm%s\033[0m' "$1" "$3"
  else
    printf '\033[38;5;%sm%s\033[0m' "$2" "$3"
  fi
}

tag() {
  case "$1" in
    INFO)
      if ((COLOR)); then paint_rgb '74;222;128' 42 '[INFO]'; else printf '[INFO]'; fi
      ;;
    WARN)
      if ((COLOR)); then paint_rgb '251;191;36' 214 '[WARN]'; else printf '[WARN]'; fi
      ;;
    ERROR)
      if ((COLOR)); then paint_rgb '248;113;113' 203 '[ERROR]'; else printf '[ERROR]'; fi
      ;;
  esac
}

info() {
  if [[ -n "$STATUS_LOG" ]]; then
    printf 'INFO\t%s\n' "$*" >>"$STATUS_LOG"
    return 0
  fi
  printf '%s %s\n' "$(tag INFO)" "$*"
}

warn() {
  if [[ -n "$STATUS_LOG" ]]; then
    printf 'WARN\t%s\n' "$*" >>"$STATUS_LOG"
    return 0
  fi
  printf '%s %s\n' "$(tag WARN)" "$*" >&2
}

die() {
  if [[ -n "$STATUS_LOG" ]]; then
    printf 'ERROR\t%s\n' "$*" >>"$STATUS_LOG"
    exit 1
  fi
  printf '%s %s\n' "$(tag ERROR)" "$*" >&2
  exit 1
}

rstrip() {
  printf '%s' "${1%"${1##*[! ]}"}"
}

print_banner() {
  local i line smart pantry

  if ((UI_WIDTH == 0)); then
    if ((COLOR)); then
      printf '%s\n' "$(paint_rgb '134;239;172' 121 'SmartPantry dev runner')"
    else
      printf 'SmartPantry dev runner\n'
    fi
    return
  fi

  if ((BANNER_COMPACT)); then
    if ((COLOR)); then
      printf '  %s %s %s\n' \
        "$(paint_rgb '134;239;172' 121 '██████')" \
        "$(paint_rgb '251;191;36' 214 'SMART PANTRY')" \
        "$(paint_rgb '134;239;172' 121 '██████')"
    else
      printf '  ██████ SMART PANTRY ██████\n'
    fi
    return
  fi

  local split_ok=0
  (( ${#BANNER[0]} == 100 )) && split_ok=1

  for i in "${!BANNER[@]}"; do
    line="${BANNER[$i]}"
    if ((COLOR)); then
      if ((split_ok)); then
        smart="${line:0:48}"
        pantry=$(rstrip "${line:48}")
        printf '%s%s\n' \
          "$(paint_rgb "${SMART_RGB[$i]}" "${SMART_256[$i]}" "$smart")" \
          "$(paint_rgb "${PANTRY_RGB[$i]}" "${PANTRY_256[$i]}" "$pantry")"
      else
        printf '%s\n' "$(paint_rgb "${SMART_RGB[$i]}" "${SMART_256[$i]}" "$(rstrip "$line")")"
      fi
    else
      printf '%s\n' "$(rstrip "$line")"
    fi
  done
}

print_rule() {
  local i
  ((UI_WIDTH > 0)) || return 0
  if ((COLOR)); then printf '\033[38;5;%sm' 28; fi
  printf '  '
  for ((i = 0; i < UI_WIDTH; i++)); do printf '─'; done
  if ((COLOR)); then printf '\033[0m'; fi
  printf '\n'
}

print_header() {
  print_banner
  printf '\n'

  if ((UI_WIDTH == 0)); then
    return
  fi

  if ((COLOR)); then
    if ((BANNER_COMPACT)); then
      if ((UI_COLS >= 40)); then
        printf '\033[2m  SmartPantry dev runner · Ctrl+C stops\033[0m\n'
      else
        printf '\033[2m  SmartPantry dev runner\033[0m\n'
      fi
    else
      printf '\033[2m  SmartPantry dev runner · frontend + recipe-generator · Ctrl+C stops both\033[0m\n'
    fi
  else
    if ((BANNER_COMPACT)); then
      if ((UI_COLS >= 40)); then
        printf '  SmartPantry dev runner - Ctrl+C stops\n'
      else
        printf '  SmartPantry dev runner\n'
      fi
    else
      printf '  SmartPantry dev runner - frontend + recipe-generator - Ctrl+C stops both\n'
    fi
  fi

  print_rule
  printf '\n'
}

detect_layout() {
  local cols="${1:-80}"
  UI_COLS="$cols"
  if ((cols >= 100)); then
    BANNER_COMPACT=0
    UI_WIDTH=98
    HEADER_LINES=10
  elif ((cols >= 28)); then
    BANNER_COMPACT=1
    UI_WIDTH=26
    HEADER_LINES=5
  else
    BANNER_COMPACT=1
    UI_WIDTH=0
    HEADER_LINES=2
  fi
}

restore_ui() {
  if ((UI_PINNED)); then
    printf '\033[0m\033[r'
    local rows
    rows=$(tput lines 2>/dev/null || printf '24')
    printf '\033[%d;1H' "$rows"
    UI_PINNED=0
  fi
}

setup_ui() {
  color_init

  local cols=80 rows=24
  if ((IS_TTY)); then
    printf '\033]0;SmartPantry - dev runner\007'
    cols=$(tput cols 2>/dev/null || printf '80')
    rows=$(tput lines 2>/dev/null || printf '24')
  fi

  detect_layout "$cols"

  if ((IS_TTY)); then
    printf '\033[2J\033[H'
    print_header

    if ((rows > HEADER_LINES + 5)); then
      printf '\033[%d;%dr' $((HEADER_LINES + 1)) "$rows"
      printf '\033[%d;1H' $((HEADER_LINES + 1))
      UI_PINNED=1
    fi
  else
    print_header
  fi
}

env_file_value() {
  local file="$1" key="$2" line
  [[ -f "$file" ]] || return 0
  line=$(grep -E "^[[:space:]]*(export[[:space:]]+)?${key}[[:space:]]*=" "$file" | tail -n 1 || true)
  [[ -n "$line" ]] || return 0
  printf '%s\n' "${line#*=}" |
    sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//; s/^"(.*)"$/\1/; s/^'\''(.*)'\''$/\1/' |
    tr -d '\015'
}

value_from_env_or_file() {
  local key="$1" file="$2"
  local value

  value=$(printenv "$key" 2>/dev/null || true)
  if [[ -z "$value" ]]; then
    value=$(env_file_value "$file" "$key")
  fi
  printf '%s' "$value"
}

kill_tree() {
  local pid="$1" child
  [[ -n "$pid" ]] || return 0

  if command -v pgrep >/dev/null 2>&1; then
    for child in $(pgrep -P "$pid" 2>/dev/null || true); do
      kill_tree "$child"
    done
  fi

  kill "$pid" 2>/dev/null || true
}

stop_inline_generator() {
  if [[ -n "$GENERATOR_PID" ]] && kill -0 "$GENERATOR_PID" 2>/dev/null; then
    kill "$GENERATOR_PID" 2>/dev/null || true
    wait "$GENERATOR_PID" 2>/dev/null || true
  fi
}

stop_dashboard_processes() {
  if [[ -n "$FRONTEND_PID" ]]; then
    kill_tree "$FRONTEND_PID"
    FRONTEND_PID=""
  fi

  if [[ -n "$GENERATOR_SUP_PID" ]]; then
    kill_tree "$GENERATOR_SUP_PID"
    GENERATOR_SUP_PID=""
  fi
}

cleanup() {
  stop_dashboard_processes
  stop_inline_generator

  if ((DASHBOARD_ACTIVE)); then
    printf '\033[0m\033[?25h\033[?1049l'
    DASHBOARD_ACTIVE=0
  fi

  restore_ui

  if [[ -n "$TMP_DIR" && -d "$TMP_DIR" ]]; then
    rm -rf "$TMP_DIR"
  fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

hard_checks() {
  if ! command -v npm >/dev/null 2>&1; then
    die "npm is not installed. Install Node.js (^22.18.0 or >=24.12.0) and try again."
  fi

  if [[ ! -d "$ROOT/node_modules" ]]; then
    die "Dependencies are not installed. Run 'npm install' in $ROOT and try again."
  fi
}

frontend_notes() {
  local spoonacular_key
  spoonacular_key=$(value_from_env_or_file VITE_SPOONACULAR_API_KEY "$ROOT/.env")

  if [[ -z "$spoonacular_key" ]]; then
    warn "VITE_SPOONACULAR_API_KEY is not set (checked the environment and $ROOT/.env)."
    warn "Recipe search will fail until you copy .env.example to .env and add a key."
  fi

  if command -v curl >/dev/null 2>&1 && curl -fsS "http://localhost:5173" >/dev/null 2>&1; then
    warn "Port 5173 is already in use; Vite will pick another port, which the recipe-generator's"
    warn "default ALLOWED_ORIGINS does not accept. Stop the other dev server if Sous Chef fails."
  fi
}

generator_state_write() {
  if [[ -n "$GENERATOR_STATE_FILE" ]]; then
    printf '%s\n' "$1" >"$GENERATOR_STATE_FILE" 2>/dev/null || true
  fi
}

start_generator() {
  local hold="${1:-}"

  local health=""
  if command -v curl >/dev/null 2>&1; then
    health=$(curl -fsS --max-time 1 "$GENERATOR_URL/healthz" 2>/dev/null || true)
  fi

  if [[ -n "$health" ]]; then
    local running_mode
    running_mode=$(printf '%s' "$health" | sed -n 's/.*"mode":"\([a-z]*\)".*/\1/p')
    if [[ -n "$running_mode" ]]; then
      generator_state_write "running:$running_mode"
    else
      generator_state_write "running"
    fi
    info "recipe-generator is already running at $GENERATOR_URL; leaving it alone."
    return
  fi

  if [[ ! -d "$GENERATOR_DIR" ]]; then
    generator_state_write "stopped"
    warn "recipe-generator not found at $GENERATOR_DIR; Sous Chef will be unavailable."
    warn "Set RECIPE_GENERATOR_DIR to point at it if it lives elsewhere."
    return
  fi

  if ! command -v cargo >/dev/null 2>&1; then
    generator_state_write "stopped"
    warn "cargo is not installed; cannot start the recipe-generator. Sous Chef will be unavailable."
    return
  fi

  local generator_env="$GENERATOR_DIR/.env"
  local mode key force_test=0 test_note=""
  mode=$(value_from_env_or_file SOUS_CHEF_MODE "$generator_env")
  mode=$(printf '%s' "$mode" | tr '[:upper:]' '[:lower:]')
  key=$(value_from_env_or_file GEMINI_API_KEY "$generator_env")

  case "$mode" in
    "" | gemini | real | live)
      if [[ -z "$key" ]]; then
        warn "GEMINI_API_KEY is not set for the recipe-generator; starting it with --test (mock recipes)."
        force_test=1
      fi
      ;;
    testing | mock | test)
      ;;
    *)
      warn "SOUS_CHEF_MODE='$mode' is not valid; starting the recipe-generator with --test."
      force_test=1
      ;;
  esac

  local bind_addr port
  bind_addr=$(value_from_env_or_file BIND_ADDR "$generator_env")
  port=$(value_from_env_or_file PORT "$generator_env")
  if [[ -n "$port" && "$port" != "8787" ]]; then
    warn "recipe-generator PORT=$port, but Vite proxies /api to localhost:8787."
    warn "Sous Chef requests will fail unless vite.config.ts is updated."
  elif [[ -n "$bind_addr" && "$bind_addr" != *":8787" ]]; then
    warn "recipe-generator BIND_ADDR=$bind_addr, but Vite proxies /api to localhost:8787."
    warn "Sous Chef requests will fail unless vite.config.ts is updated."
  fi

  info "building recipe-generator"
  if ! (cd "$GENERATOR_DIR" && cargo build --quiet); then
    generator_state_write "stopped"
    warn "recipe-generator failed to build. Continuing without Sous Chef."
    return
  fi

  if ((force_test)); then
    test_note=" (--test)"
  fi
  info "starting recipe-generator from $GENERATOR_DIR$test_note"
  if ((force_test)); then
    "$GENERATOR_DIR/target/debug/recipe-generator" --test &
  else
    "$GENERATOR_DIR/target/debug/recipe-generator" &
  fi
  GENERATOR_PID=$!

  if command -v curl >/dev/null 2>&1; then
    local waited=0
    until curl -fsS "$GENERATOR_URL/healthz" >/dev/null 2>&1; do
      if ! kill -0 "$GENERATOR_PID" 2>/dev/null; then
        generator_state_write "stopped"
        warn "recipe-generator exited during startup; see its output above. Continuing without Sous Chef."
        GENERATOR_PID=""
        return
      fi
      if ((waited >= 60)); then
        warn "recipe-generator is still starting; continuing without waiting for it."
        break
      fi
      sleep 1
      waited=$((waited + 1))
    done
    if [[ -n "$GENERATOR_PID" ]]; then
      if ((force_test)) || [[ "$mode" == testing || "$mode" == mock || "$mode" == test ]]; then
        generator_state_write "running:testing"
      else
        generator_state_write "running:gemini"
      fi
      info "recipe-generator is up at $GENERATOR_URL"
    fi
  fi

  if [[ "$hold" == "hold" && -n "$GENERATOR_PID" ]]; then
    wait "$GENERATOR_PID" 2>/dev/null || true
    generator_state_write "stopped"
  fi
}

run_inline() {
  setup_ui
  info "checking frontend prerequisites"
  hard_checks
  frontend_notes
  start_generator

  info "starting Vite at http://localhost:5173 (Ctrl+C stops both processes)"
  cd "$ROOT"
  npm run dev
}

DASHBOARD_ACTIVE=0
DASH_RESIZE=0
DASH_COLS=0
DASH_ROWS=0
DASH_MSG_W=0
DASH_B1_TOP=0
DASH_B2_TOP=0
DASH_STATUS1_H=0
DASH_STATUS2_H=0
DASH_STATUS2_TOP=0
DASH_BOX_W=0
DASH_B1_H=0
DASH_B2_H=0
DASH_GAP=1
LAST_FRONTEND_TITLE=""
LAST_GENERATOR_TITLE=""
LAST_FRONTEND_SIZE=""
LAST_GENERATOR_SIZE=""
GENERATOR_STATE="starting"

DASH_ESC=$'\033'
DASH_BEL=$'\007'
TAB=$'\t'

SLEEP_TICK=0.5
if ! sleep 0.1 2>/dev/null; then
  SLEEP_TICK=1
fi

dashboard_fits() {
  local cols rows
  cols=$(tput cols 2>/dev/null || printf '80')
  rows=$(tput lines 2>/dev/null || printf '24')
  detect_layout "$cols"
  ((cols >= 40 && rows >= HEADER_LINES + 10))
}

dashboard_enter() {
  DASHBOARD_ACTIVE=1
  printf '\033]0;SmartPantry - dev runner\007'
  printf '\033[?1049h\033[?25l\033[2J\033[H'
  trap 'DASH_RESIZE=1' WINCH
}

dashboard_status_count() {
  local log="$1"
  if [[ -s "$log" ]]; then
    wc -l <"$log" | tr -d '[:space:]'
  else
    printf '0'
  fi
}

dashboard_status_height() {
  local log="$1" max_rows="$2"
  local line msg wrapped total=0

  ((max_rows > 0)) || {
    printf '0'
    return
  }
  [[ -s "$log" ]] || {
    printf '0'
    return
  }

  while IFS= read -r line; do
    msg="${line#*$'\t'}"
    wrapped=$(printf '%s\n' "$msg" | fold -s -w "$DASH_MSG_W" | wc -l | tr -d '[:space:]')
    if ((total + wrapped > max_rows)); then
      if ((total < max_rows)); then
        total="$max_rows"
      fi
      break
    fi
    total=$((total + wrapped))
  done <"$log"

  printf '%s' "$total"
}

dashboard_geometry() {
  DASH_COLS=$(tput cols 2>/dev/null || printf '80')
  DASH_ROWS=$(tput lines 2>/dev/null || printf '24')

  detect_layout "$DASH_COLS"
  DASH_BOX_W=$((DASH_COLS - 1))
  DASH_MSG_W=$((DASH_COLS - 9))
  if ((DASH_MSG_W < 1)); then
    DASH_MSG_W=1
  fi

  DASH_GAP=1
  local avail=$((DASH_ROWS - HEADER_LINES - DASH_GAP))
  if ((avail < 6)); then
    DASH_GAP=0
    avail=$((DASH_ROWS - HEADER_LINES))
  fi
  if ((avail < 6)); then
    avail=6
  fi

  local sec1=$((avail / 2))
  local sec2=$((avail - sec1))

  DASH_STATUS1_H=$(dashboard_status_height "$FRONTEND_STATUS_LOG" $((sec1 - 3)))
  DASH_STATUS2_H=$(dashboard_status_height "$GENERATOR_STATUS_LOG" $((sec2 - 3)))

  DASH_B1_TOP=$((HEADER_LINES + 1 + DASH_STATUS1_H))
  DASH_B1_H=$((sec1 - DASH_STATUS1_H))

  DASH_STATUS2_TOP=$((HEADER_LINES + sec1 + DASH_GAP + 1))
  DASH_B2_TOP=$((DASH_STATUS2_TOP + DASH_STATUS2_H))
  DASH_B2_H=$((sec2 - DASH_STATUS2_H))
}

dashboard_draw_frame() {
  local top="$1" height="$2" title="$3" colour="$4"
  local max_title fill_n border

  if ((DASH_BOX_W < 10)); then
    return
  fi

  max_title=$((DASH_BOX_W - 5))

  if ((max_title < 1)); then
    max_title=1
  fi
  if ((${#title} > max_title)); then
    title="${title:0:max_title}"
  fi

  fill_n=$((DASH_BOX_W - 5 - ${#title}))
  printf -v fill '%*s' "$fill_n" ''
  fill=${fill// /─}
  printf '\033[%d;1H\033[38;5;%sm╭─ \033[1;38;5;%sm%s\033[0m\033[38;5;%sm %s╮\033[0m' \
    "$top" "$colour" "$colour" "$title" "$colour" "$fill"

  printf -v border '%*s' $((DASH_BOX_W - 2)) ''
  border=${border// /─}
  printf '\033[%d;1H\033[38;5;%sm╰%s╯\033[0m' \
    $((top + height - 1)) "$colour" "$border"
}

dashboard_clean_log() {
  sed -E "s/${DASH_ESC}][^${DASH_BEL}]*${DASH_BEL}//g; s/${DASH_ESC}\[[0-9;]*[A-Za-z]//g" |
    tr -d '\015' |
    LC_ALL=C tr -cd '[:print:][:space:]' |
    sed "s/${TAB}/  /g"
}

dashboard_draw_status() {
  local log="$1" top="$2" rows="$3"
  local line level msg chunk row=0 first
  ((rows > 0)) || return 0
  [[ -s "$log" ]] || return 0

  while IFS= read -r line; do
    level="${line%%$'\t'*}"
    msg="${line#*$'\t'}"
    first=1

    while IFS= read -r chunk; do
      if ((row >= rows)); then
        return 0
      fi
      if ((first)); then
        printf '\033[%d;1H%s %s\033[K' $((top + row)) "$(tag "$level")" "$chunk"
        first=0
      else
        printf '\033[%d;1H        %s\033[K' $((top + row)) "$chunk"
      fi
      row=$((row + 1))
    done < <(printf '%s\n' "$msg" | fold -s -w "$DASH_MSG_W")
  done <"$log"
}

dashboard_draw_content() {
  local top="$1" height="$2" log="$3" colour="$4"
  local content_h=$((height - 2))
  local inner=$((DASH_BOX_W - 4))
  local i text line line_count=0
  local -a lines
  lines=()

  if ((content_h < 1 || inner < 1)); then
    return
  fi

  if [[ -s "$log" ]]; then
    while IFS= read -r line; do
      lines[$line_count]="$line"
      line_count=$((line_count + 1))
    done < <(tail -n "$content_h" "$log" 2>/dev/null | dashboard_clean_log)
  fi

  if ((line_count == 0)); then
    lines[0]='waiting for output...'
    line_count=1
  fi

  for ((i = 0; i < content_h; i++)); do
    if ((i < line_count)); then
      text="${lines[$i]}"
    else
      text=""
    fi
    if ((${#text} > inner)); then
      text="${text:0:inner}"
    fi
    printf '\033[%d;1H\033[38;5;%sm│\033[0m \033[0m%-*s\033[0m \033[38;5;%sm│\033[0m' \
      $((top + 1 + i)) "$colour" "$inner" "$text" "$colour"
  done
}

dashboard_frontend_state() {
  if [[ -n "$FRONTEND_PID" ]] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    printf 'running'
  else
    printf 'exited'
  fi
}

dashboard_generator_state() {
  local state=""

  if [[ -n "$GENERATOR_STATE_FILE" && -s "$GENERATOR_STATE_FILE" ]]; then
    state=$(head -n 1 "$GENERATOR_STATE_FILE" 2>/dev/null || true)
  fi

  if [[ -n "$state" ]]; then
    printf '%s' "$state"
    return
  fi

  if [[ -n "$GENERATOR_SUP_PID" ]] && kill -0 "$GENERATOR_SUP_PID" 2>/dev/null; then
    printf 'starting'
  else
    printf 'stopped'
  fi
}

dashboard_draw() {
  local frontend_state generator_state frontend_size generator_size
  local f_title g_title

  frontend_state=$(dashboard_frontend_state)
  generator_state="$GENERATOR_STATE"
  f_title="FRONTEND - npm run dev - $frontend_state"
  g_title="RECIPE-GENERATOR - $generator_state"

  if [[ "$f_title" != "$LAST_FRONTEND_TITLE" ]]; then
    dashboard_draw_frame "$DASH_B1_TOP" "$DASH_B1_H" "$f_title" 34
    LAST_FRONTEND_TITLE="$f_title"
  fi

  if [[ "$g_title" != "$LAST_GENERATOR_TITLE" ]]; then
    dashboard_draw_frame "$DASH_B2_TOP" "$DASH_B2_H" "$g_title" 214
    LAST_GENERATOR_TITLE="$g_title"
  fi

  frontend_size=$(wc -c <"$FRONTEND_LOG" 2>/dev/null || printf '0')
  if [[ "$frontend_size" != "$LAST_FRONTEND_SIZE" ]]; then
    dashboard_draw_content "$DASH_B1_TOP" "$DASH_B1_H" "$FRONTEND_LOG" 34
    LAST_FRONTEND_SIZE="$frontend_size"
  fi

  generator_size=$(wc -c <"$GENERATOR_LOG" 2>/dev/null || printf '0')
  if [[ "$generator_size" != "$LAST_GENERATOR_SIZE" ]]; then
    dashboard_draw_content "$DASH_B2_TOP" "$DASH_B2_H" "$GENERATOR_LOG" 214
    LAST_GENERATOR_SIZE="$generator_size"
  fi
}

dashboard_layout() {
  dashboard_geometry
  printf '\033[2J\033[H'
  print_header
  dashboard_draw_status "$FRONTEND_STATUS_LOG" $((HEADER_LINES + 1)) "$DASH_STATUS1_H"
  dashboard_draw_status "$GENERATOR_STATUS_LOG" "$DASH_STATUS2_TOP" "$DASH_STATUS2_H"
  LAST_FRONTEND_TITLE=""
  LAST_GENERATOR_TITLE=""
  LAST_FRONTEND_SIZE=""
  LAST_GENERATOR_SIZE=""
  dashboard_draw
}

dashboard_loop() {
  local tick=0 status1 status2 cur1 cur2
  status1=$(dashboard_status_count "$FRONTEND_STATUS_LOG")
  status2=$(dashboard_status_count "$GENERATOR_STATUS_LOG")

  while :; do
    if ((DASH_RESIZE)); then
      DASH_RESIZE=0
      dashboard_layout
    fi

    cur1=$(dashboard_status_count "$FRONTEND_STATUS_LOG")
    cur2=$(dashboard_status_count "$GENERATOR_STATUS_LOG")
    if [[ "$cur1" != "$status1" || "$cur2" != "$status2" ]]; then
      status1="$cur1"
      status2="$cur2"
      dashboard_layout
    fi

    if ((tick % 4 == 0)); then
      GENERATOR_STATE=$(dashboard_generator_state)
    fi

    dashboard_draw
    tick=$((tick + 1))
    sleep "$SLEEP_TICK"
  done
}

run_dashboard() {
  hard_checks

  TMP_DIR=$(mktemp -d "${TMPDIR:-/tmp}/smartpantry.XXXXXX")
  FRONTEND_LOG="$TMP_DIR/frontend.log"
  GENERATOR_LOG="$TMP_DIR/generator.log"
  FRONTEND_STATUS_LOG="$TMP_DIR/frontend.status"
  GENERATOR_STATUS_LOG="$TMP_DIR/generator.status"
  GENERATOR_STATE_FILE="$TMP_DIR/generator.state"
  : >"$FRONTEND_LOG"
  : >"$GENERATOR_LOG"
  : >"$FRONTEND_STATUS_LOG"
  : >"$GENERATOR_STATUS_LOG"
  : >"$GENERATOR_STATE_FILE"

  STATUS_LOG="$FRONTEND_STATUS_LOG"
  info "checking frontend prerequisites"
  frontend_notes
  info "starting npm run dev"
  STATUS_LOG=""

  dashboard_enter

  (
    trap - EXIT INT TERM HUP
    cd "$ROOT"
    exec npm run dev
  ) >>"$FRONTEND_LOG" 2>&1 &
  FRONTEND_PID=$!

  (
    trap - EXIT INT TERM HUP
    STATUS_LOG="$GENERATOR_STATUS_LOG"
    start_generator hold
  ) >>"$GENERATOR_LOG" 2>&1 &
  GENERATOR_SUP_PID=$!

  dashboard_layout
  dashboard_loop
}

color_init

if [[ -t 1 && "${TERM:-dumb}" != "dumb" && -z "${SMARTPANTRY_PLAIN:-}" ]] &&
  command -v tput >/dev/null 2>&1 && dashboard_fits; then
  run_dashboard
else
  run_inline
fi
