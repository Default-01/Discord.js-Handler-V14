#!/bin/bash

if ! command -v node &> /dev/null; then
    echo "Error: Node.js not found. Install from https://nodejs.org"
    read -p "Press Enter to exit..."
    exit 1
fi

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
BOT_DIR="$SCRIPT_DIR/bot"

cd "$BOT_DIR" || {
    echo "Error: Could not find bot directory"
    read -p "Press Enter to exit..."
    exit 1
}

[ -f "package.json" ] && rm package.json

cat > package.json << 'EOF'
{
  "name": "dbd-bot",
  "version": "1.0.0",
  "main": "./index.js",
  "type": "module",
  "dependencies": {
    "better-sqlite3": "^13.2.0",
		"chalk": "^6.0.1",
		"discord.js": "^14.28.1",
		"dotenv": "^18.0.10",
		"kysely": "^0.29.9",
		"mysql2": "^3.24.6",
		"zod": "^4.6.7"
  }
}
EOF

echo "Installing dependencies..."
npm install

if [ $? -ne 0 ]; then
    echo "Error: Failed to install dependencies"
    read -p "Press Enter to exit..."
    exit 1
fi

clear
echo "Starting bot..."
node index.js
echo -e "${YELLOW}======================================================${NC}"
echo -e "${YELLOW}Bot has stopped.${NC}"
echo -e "${YELLOW}======================================================${NC}"
read -p "Press Enter to exit..."