#!/bin/bash

echo "Starting Wordlist Generator Local Server..."
echo

# Check if Node.js is installed
if command -v node &> /dev/null; then
    echo "Using Node.js server..."
    node server.js
elif command -v python3 &> /dev/null; then
    echo "Node.js not found. Using Python3 HTTP server..."
    python3 -m http.server 8000
elif command -v python &> /dev/null; then
    echo "Node.js not found. Using Python HTTP server..."
    python -m http.server 8000
else
    echo "❌ Neither Node.js nor Python found!"
    echo "Please install one of the following:"
    echo "  • Node.js: https://nodejs.org/"
    echo "  • Python: https://python.org/"
    exit 1
fi
