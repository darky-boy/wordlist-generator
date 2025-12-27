# 🚀 Local Server Setup for Wordlist Generator

This guide will help you set up a local server to test the wordlist generator with Web Workers support.

## 📋 Prerequisites

You need one of the following installed on your machine:

- **Node.js** (recommended): Download from [nodejs.org](https://nodejs.org/)
- **Python 3**: Download from [python.org](https://python.org/)

## 🚀 Quick Start

### Option 1: Using Node.js (Recommended)

1. **Open terminal/command prompt** in the project directory
2. **Run the server:**
   ```bash
   node server.js
   ```
3. **Open your browser** and go to: `http://localhost:8000`

### Option 2: Using Python

1. **Open terminal/command prompt** in the project directory
2. **Run Python server:**
   ```bash
   # Python 3
   python3 -m http.server 8000
   
   # Or Python 2
   python -m http.server 8000
   ```
3. **Open your browser** and go to: `http://localhost:8000`

### Option 3: Using Batch/Script Files

**Windows:**
- Double-click `start-server.bat`

**Linux/Mac:**
- Run: `chmod +x start-server.sh && ./start-server.sh`

## 🌐 Accessing the Application

Once the server is running, you can access:

- **Main Application**: `http://localhost:8000/`
- **Web Worker Demo**: `http://localhost:8000/worker-integration-demo.html`

## 🔧 Testing Web Workers

Web Workers require a proper HTTP server (not file:// protocol). The local server ensures:

- ✅ **CORS Headers**: Proper cross-origin support
- ✅ **MIME Types**: Correct JavaScript file serving
- ✅ **Security**: Safe file serving without directory traversal
- ✅ **Web Workers**: Full Web Worker support

## 📁 Project Structure

```
wordlist-generator/
├── index.html                          # Main application
├── wordlist-generator-streaming.js    # Streaming generator
├── wordlist-generator-enhanced.js      # Enhanced with Web Workers
├── wordlist-worker.js                 # Web Worker file
├── web-worker-integration.js          # Integration script
├── worker-integration-demo.html       # Demo page
├── server.js                          # Node.js server
├── start-server.bat                   # Windows batch file
├── start-server.sh                    # Linux/Mac script
└── README-LOCAL-SETUP.md              # This file
```

## 🧪 Testing Features

### 1. Basic Wordlist Generator
- Enter base words in the textarea
- Test different transformation options
- Verify real-time preview updates
- Test download functionality

### 2. Advanced Features Tab
- Test pattern templates with placeholders
- Try regex filtering
- Test custom leetspeak mappings
- Test combinations and permutations
- Verify memory safety warnings

### 3. Web Worker Integration
- Check browser console for worker status
- Test large wordlist generation
- Verify UI remains responsive
- Test stop/cancel functionality

## 🐛 Troubleshooting

### Port Already in Use
If port 8000 is busy, you can:
1. **Kill the process using port 8000:**
   ```bash
   # Windows
   netstat -ano | findstr :8000
   taskkill /PID <PID_NUMBER> /F
   
   # Linux/Mac
   lsof -ti:8000 | xargs kill -9
   ```

2. **Or change the port in server.js:**
   ```javascript
   const PORT = 8001; // Change to different port
   ```

### Web Workers Not Working
- Ensure you're accessing via `http://localhost:8000` (not file://)
- Check browser console for errors
- Verify all JavaScript files are loading correctly

### File Not Found Errors
- Ensure all files are in the same directory
- Check file permissions
- Verify file names match exactly

## 🔍 Browser Console Testing

Open browser developer tools (F12) and check:

1. **Console Messages:**
   ```
   Web Worker integration initialized
   Worker ready
   Generated X words...
   ```

2. **Network Tab:**
   - Verify all files load with 200 status
   - Check Web Worker file loads correctly

3. **Application Tab:**
   - Check Web Workers are running
   - Verify no CORS errors

## 📊 Performance Testing

Test with different wordlist sizes:

- **Small**: 100-1000 words
- **Medium**: 10,000-100,000 words  
- **Large**: 1,000,000+ words

Monitor:
- Memory usage in browser dev tools
- UI responsiveness during generation
- Web Worker communication
- Download performance

## 🛑 Stopping the Server

- **Terminal**: Press `Ctrl+C`
- **Batch file**: Close the command window
- **Script**: Press `Ctrl+C` or close terminal

## 📝 Notes

- The server serves files from the current directory
- Web Workers require HTTP protocol (not file://)
- All JavaScript files are served with proper MIME types
- CORS headers are included for Web Worker support
- The server includes security measures against directory traversal

## 🆘 Support

If you encounter issues:

1. Check browser console for errors
2. Verify all files are present
3. Ensure Node.js/Python is installed
4. Try a different port if 8000 is busy
5. Check file permissions

Happy testing! 🎉
