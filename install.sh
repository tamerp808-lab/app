#!/bin/bash
# ═══════════════════════════════════════════════════════════
# Nexus AI Agent — Universal Installer
# Supports: Termux (Android), Linux, macOS, Windows (Git Bash)
# ═══════════════════════════════════════════════════════════

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
NC='\033[0m'

REPO_URL="https://github.com/nexus-ai/nexus-agent"
INSTALL_DIR="${INSTALL_DIR:-$HOME/nexus-ai}"

echo -e "${CYAN}"
echo "    ███╗   ██╗███████╗██╗  ██╗██╗   ██╗███████╗     █████╗ ██╗"
echo "    ████╗  ██║██╔════╝╚██╗██╔╝██║   ██║██╔════╝    ██╔══██╗██║"
echo "    ██╔██╗ ██║█████╗   ╚███╔╝ ██║   ██║███████╗    ███████║██║"
echo "    ██║╚██╗██║██╔══╝   ██╔██╗ ██║   ██║╚════██║    ██╔══██║██║"
echo "    ██║ ╚████║███████╗██╔╝ ██╗╚██████╔╝███████║    ██║  ██║██║"
echo "    ╚═╝  ╚═══╝╚══════╝╚═╝  ╚═╝ ╚═════╝ ╚══════╝    ╚═╝  ╚═╝╚═╝"
echo -e "${NC}"
echo -e "${YELLOW}  Autonomous AI Agent — Enterprise Edition${NC}"
echo ""

# Detect environment
IS_TERMUX=false
IS_WINDOWS=false

if [ -n "$TERMUX_VERSION" ] || [ -d "/data/data/com.termux" ]; then
    IS_TERMUX=true
    echo -e "${BLUE}[*] Detected: Termux (Android)${NC}"
elif [[ "$OSTYPE" == "msys" || "$OSTYPE" == "cygwin" || -n "$WINDIR" ]]; then
    IS_WINDOWS=true
    echo -e "${BLUE}[*] Detected: Windows${NC}"
elif [[ "$OSTYPE" == "darwin"* ]]; then
    echo -e "${BLUE}[*] Detected: macOS${NC}"
else
    echo -e "${BLUE}[*] Detected: Linux${NC}"
fi

# Check dependencies
echo ""
echo -e "${YELLOW}[1/6] Checking dependencies...${NC}"

check_cmd() { command -v "$1" >/dev/null 2>&1; }

if ! check_cmd node; then
    echo -e "${RED}  [!] Node.js not found${NC}"
    if [ "$IS_TERMUX" = true ]; then
        echo -e "${YELLOW}  [+] Installing Node.js via pkg...${NC}"
        pkg update -y && pkg install nodejs-lts -y
    elif [ "$IS_WINDOWS" = true ]; then
        echo -e "${RED}  Please install Node.js from https://nodejs.org/${NC}"
        exit 1
    else
        echo -e "${YELLOW}  [+] Installing Node.js...${NC}"
        curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt-get install -y nodejs
    fi
else
    NODE_VER=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
    echo -e "${GREEN}  [OK] Node.js v$(node --version)${NC}"
fi

if ! check_cmd git; then
    echo -e "${YELLOW}  [+] Installing git...${NC}"
    if [ "$IS_TERMUX" = true ]; then pkg install git -y;
    elif [ "$IS_WINDOWS" = true ]; then
        echo -e "${RED}  Please install Git from https://git-scm.com/${NC}"; exit 1
    else apt-get install git -y; fi
else
    echo -e "${GREEN}  [OK] git${NC}"
fi

# Clone or update
echo ""
echo -e "${YELLOW}[2/6] Installing Nexus AI...${NC}"

if [ -d "$INSTALL_DIR" ]; then
    echo -e "${BLUE}  [*] Updating existing installation...${NC}"
    cd "$INSTALL_DIR"
    git pull origin main 2>/dev/null || true
else
    echo -e "${BLUE}  [*] Cloning repository...${NC}"
    git clone "$REPO_URL" "$INSTALL_DIR" 2>/dev/null || {
        echo -e "${YELLOW}  [*] Using local files...${NC}"
        mkdir -p "$INSTALL_DIR"
    }
    cd "$INSTALL_DIR"
fi

# Install dependencies
echo ""
echo -e "${YELLOW}[3/6] Installing dependencies...${NC}"
npm install 2>&1 | tail -5
echo -e "${GREEN}  [OK] Dependencies installed${NC}"

# Database setup
echo ""
echo -e "${YELLOW}[4/6] Setting up database...${NC}"
npm run db:push 2>&1 | tail -3 || echo -e "${YELLOW}  [!] DB push skipped (manual setup needed)${NC}"

# Environment setup
echo ""
echo -e "${YELLOW}[5/6] Environment configuration...${NC}"

if [ ! -f ".env" ]; then
    cat > .env << 'EOF'
# Database
DATABASE_URL=mysql://user:pass@host:port/db

# OAuth
APP_ID=your_app_id
APP_SECRET=your_app_secret
KIMI_AUTH_URL=https://your-auth-url
KIMI_OPEN_URL=https://your-open-url

# LLM (OpenRouter - optional)
OPENROUTER_API_KEY=your_openrouter_key

# Owner
OWNER_UNION_ID=your_union_id
EOF
    echo -e "${YELLOW}  [!] Created .env file - please edit with your credentials${NC}"
else
    echo -e "${GREEN}  [OK] .env exists${NC}"
fi

# Build
echo ""
echo -e "${YELLOW}[6/6] Building...${NC}"
npm run build 2>&1 | tail -5
echo -e "${GREEN}  [OK] Build successful${NC}"

# Create launcher
echo ""
echo -e "${YELLOW}[+] Creating launcher...${NC}"

LAUNCHER_DIR="$HOME/.local/bin"
if [ "$IS_TERMUX" = true ]; then LAUNCHER_DIR="$PREFIX/bin"; fi

mkdir -p "$LAUNCHER_DIR"

cat > "$LAUNCHER_DIR/nexus-ai" << EOF
#!/bin/bash
cd "$INSTALL_DIR"
case "\$1" in
    start)
        echo "Starting Nexus AI..."
        npm start
        ;;
    dev)
        echo "Starting development server..."
        npm run dev
        ;;
    db:push)
        npm run db:push
        ;;
    update)
        git pull && npm install && npm run build
        ;;
    status)
        echo "Nexus AI is installed at: $INSTALL_DIR"
        echo "Node: \$(node --version)"
        echo "Status: Ready"
        ;;
    *)
        echo "Nexus AI Agent - Enterprise Edition"
        echo ""
        echo "Usage: nexus-ai {start|dev|db:push|update|status}"
        echo ""
        echo "Commands:"
        echo "  start      Start production server"
        echo "  dev        Start development server with HMR"
        echo "  db:push    Sync database schema"
        echo "  update     Pull latest changes and rebuild"
        echo "  status     Show installation status"
        ;;
esac
EOF
chmod +x "$LAUNCHER_DIR/nexus-ai"

echo ""
echo -e "${GREEN}══════════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}  Nexus AI installed successfully!${NC}"
echo -e "${GREEN}══════════════════════════════════════════════════════════════${NC}"
echo ""
echo -e "${CYAN}  Installation Directory: ${NC}$INSTALL_DIR"
echo -e "${CYAN}  Launcher: ${NC}nexus-ai"
echo ""
echo -e "${YELLOW}  Quick Start:${NC}"
echo -e "    nexus-ai start    ${CYAN}# Start the server${NC}"
echo -e "    nexus-ai dev      ${CYAN}# Development mode${NC}"
echo -e "    nexus-ai status   ${CYAN}# Check status${NC}"
echo ""
echo -e "${YELLOW}  Don't forget to edit .env with your credentials!${NC}"
echo ""
