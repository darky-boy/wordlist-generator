// ============================================================================
// SIMPLE LOCAL SERVER FOR WORDLIST GENERATOR
// ============================================================================
// Added custom proxy route for CORS handling

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = 8000;
const HOST = 'localhost';

// MIME types for different file extensions
const mimeTypes = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.txt': 'text/plain'
};

// CORS headers for Web Workers
const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
};

// Proxy configuration
const PROXY_TIMEOUT = 30000; // 30 seconds
const MAX_CONTENT_LENGTH = 10 * 1024 * 1024; // 10MB limit

/**
 * Handle proxy requests to external URLs
 */
function handleProxyRequest(req, res) {
    const parsedUrl = url.parse(req.url, true);
    const targetUrl = parsedUrl.query.url;
    
    // Validate URL parameter
    if (!targetUrl) {
        res.writeHead(400, { 
            'Content-Type': 'application/json',
            ...corsHeaders 
        });
        res.end(JSON.stringify({ 
            error: 'Missing url parameter',
            message: 'Please provide a url parameter: /proxy?url=https://example.com'
        }));
        return;
    }
    
    // Validate URL format
    let targetUrlObj;
    try {
        targetUrlObj = new URL(targetUrl);
        if (!['http:', 'https:'].includes(targetUrlObj.protocol)) {
            throw new Error('Invalid protocol');
        }
    } catch (error) {
        res.writeHead(400, { 
            'Content-Type': 'application/json',
            ...corsHeaders 
        });
        res.end(JSON.stringify({ 
            error: 'Invalid URL',
            message: 'URL must start with http:// or https://'
        }));
        return;
    }
    
    console.log(`🔄 Proxying request to: ${targetUrl}`);
    
    // Choose http or https module based on target URL
    const client = targetUrlObj.protocol === 'https:' ? https : http;
    
    // Create request options
    const options = {
        hostname: targetUrlObj.hostname,
        port: targetUrlObj.port || (targetUrlObj.protocol === 'https:' ? 443 : 80),
        path: targetUrlObj.pathname + targetUrlObj.search,
        method: 'GET',
        headers: {
            'User-Agent': 'WordlistGenerator/1.0',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Accept-Encoding': 'gzip, deflate',
            'Connection': 'keep-alive',
            'Upgrade-Insecure-Requests': '1'
        },
        timeout: PROXY_TIMEOUT
    };
    
    // Make the request
    const proxyReq = client.request(options, (proxyRes) => {
        let contentLength = 0;
        let chunks = [];
        
        // Check content length
        const contentLengthHeader = proxyRes.headers['content-length'];
        if (contentLengthHeader && parseInt(contentLengthHeader) > MAX_CONTENT_LENGTH) {
            console.log(`⚠️  Content too large: ${contentLengthHeader} bytes`);
            res.writeHead(413, { 
                'Content-Type': 'application/json',
                ...corsHeaders 
            });
            res.end(JSON.stringify({ 
                error: 'Content too large',
                message: 'The requested content is too large to proxy'
            }));
            return;
        }
        
        // Set response headers
        const responseHeaders = {
            ...corsHeaders,
            'Content-Type': proxyRes.headers['content-type'] || 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
        };
        
        // Copy some headers from the target response
        const headersToForward = [
            'content-type', 'content-encoding', 'content-language',
            'last-modified', 'etag'
        ];
        
        headersToForward.forEach(header => {
            if (proxyRes.headers[header]) {
                responseHeaders[header] = proxyRes.headers[header];
            }
        });
        
        res.writeHead(proxyRes.statusCode, responseHeaders);
        
        // Handle response data
        proxyRes.on('data', (chunk) => {
            contentLength += chunk.length;
            
            // Check if content is getting too large
            if (contentLength > MAX_CONTENT_LENGTH) {
                console.log(`⚠️  Content exceeded limit during streaming: ${contentLength} bytes`);
                proxyReq.destroy();
                res.end();
                return;
            }
            
            chunks.push(chunk);
            res.write(chunk);
        });
        
        proxyRes.on('end', () => {
            console.log(`✅ Proxy request completed: ${contentLength} bytes`);
            res.end();
        });
        
        proxyRes.on('error', (error) => {
            console.error(`❌ Proxy response error:`, error.message);
            if (!res.headersSent) {
                res.writeHead(500, { 
                    'Content-Type': 'application/json',
                    ...corsHeaders 
                });
                res.end(JSON.stringify({ 
                    error: 'Proxy response error',
                    message: error.message
                }));
            }
        });
    });
    
    // Handle request errors
    proxyReq.on('error', (error) => {
        console.error(`❌ Proxy request error:`, error.message);
        if (!res.headersSent) {
            res.writeHead(500, { 
                'Content-Type': 'application/json',
                ...corsHeaders 
            });
            res.end(JSON.stringify({ 
                error: 'Proxy request failed',
                message: error.message
            }));
        }
    });
    
    // Handle timeout
    proxyReq.on('timeout', () => {
        console.error(`⏰ Proxy request timeout for: ${targetUrl}`);
        proxyReq.destroy();
        if (!res.headersSent) {
            res.writeHead(504, { 
                'Content-Type': 'application/json',
                ...corsHeaders 
            });
            res.end(JSON.stringify({ 
                error: 'Request timeout',
                message: 'The target server took too long to respond'
            }));
        }
    });
    
    // Set timeout
    proxyReq.setTimeout(PROXY_TIMEOUT);
    
    // End the request
    proxyReq.end();
}

// Create HTTP server
const server = http.createServer((req, res) => {
    const parsedUrl = url.parse(req.url);
    let pathname = parsedUrl.pathname;
    
    // Handle proxy requests
    if (pathname === '/proxy') {
        handleProxyRequest(req, res);
        return;
    }
    
    // Default to index.html for root
    if (pathname === '/') {
        pathname = '/index.html';
    }
    
    // Remove leading slash
    const filePath = path.join(__dirname, pathname.substring(1));
    
    // Security check - prevent directory traversal
    if (!filePath.startsWith(__dirname)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
    }
    
    // Check if file exists
    fs.access(filePath, fs.constants.F_OK, (err) => {
        if (err) {
            // File not found
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('File not found');
            return;
        }
        
        // Get file extension and MIME type
        const ext = path.extname(filePath).toLowerCase();
        const mimeType = mimeTypes[ext] || 'application/octet-stream';
        
        // Read and serve file
        fs.readFile(filePath, (err, data) => {
            if (err) {
                res.writeHead(500, { 'Content-Type': 'text/plain' });
                res.end('Internal server error');
                return;
            }
            
            // Set headers
            const headers = {
                'Content-Type': mimeType,
                'Cache-Control': 'no-cache',
                ...corsHeaders
            };
            
            res.writeHead(200, headers);
            res.end(data);
        });
    });
});

// Start server
server.listen(PORT, HOST, () => {
    console.log('🚀 Wordlist Generator Local Server');
    console.log('================================');
    console.log(`📡 Server running at: http://${HOST}:${PORT}`);
    console.log(`📁 Serving files from: ${__dirname}`);
    console.log('');
    console.log('📋 Available endpoints:');
    console.log(`   • Main app: http://${HOST}:${PORT}/`);
    console.log(`   • Demo: http://${HOST}:${PORT}/worker-integration-demo.html`);
    console.log(`   • Proxy: http://${HOST}:${PORT}/proxy?url=<target_url>`);
    console.log('');
    console.log('🔧 Web Workers are enabled for local testing');
    console.log('💡 Press Ctrl+C to stop the server');
    console.log('');
});

// Handle server errors
server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is already in use. Try a different port or stop the other server.`);
        console.error('💡 You can change the PORT variable in server.js');
    } else {
        console.error('❌ Server error:', err);
    }
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down server...');
    server.close(() => {
        console.log('✅ Server stopped');
        process.exit(0);
    });
});
