package com.example.server

import java.io.BufferedReader
import java.io.InputStream
import java.io.InputStreamReader

class HttpRequest(
    val method: String,
    val path: String,
    val headers: Map<String, String>,
    val body: String
)

/**
 * Manually parses an HTTP request from an active Socket InputStream.
 */
object HttpParser {

    fun parse(inputStream: InputStream): HttpRequest? {
        val reader = BufferedReader(InputStreamReader(inputStream, Charsets.UTF_8))
        
        // 1. Parse Request Line (e.g. "POST /register HTTP/1.1")
        val requestLine = reader.readLine() ?: return null
        if (requestLine.isBlank()) return null
        
        val parts = requestLine.split(" ")
        if (parts.size < 2) return null
        val method = parts[0].uppercase()
        val path = parts[1]
        
        // 2. Parse Headers
        val headers = mutableMapOf<String, String>()
        var line: String?
        while (true) {
            line = reader.readLine()
            if (line == null || line.isEmpty()) break
            val colonIndex = line.indexOf(':')
            if (colonIndex != -1) {
                val key = line.substring(0, colonIndex).trim().lowercase()
                val value = line.substring(colonIndex + 1).trim()
                headers[key] = value
            }
        }
        
        // 3. Parse Body if Content-Length is present
        var body = ""
        val contentLengthStr = headers["content-length"]
        if (contentLengthStr != null) {
            try {
                val contentLength = contentLengthStr.toInt()
                if (contentLength > 0) {
                    val buffer = CharArray(contentLength)
                    var totalRead = 0
                    while (totalRead < contentLength) {
                        val read = reader.read(buffer, totalRead, contentLength - totalRead)
                        if (read == -1) break
                        totalRead += read
                    }
                    body = String(buffer, 0, totalRead)
                }
            } catch (e: NumberFormatException) {
                // Ignore invalid content-length
            }
        }
        
        return HttpRequest(method, path, headers, body)
    }
}
