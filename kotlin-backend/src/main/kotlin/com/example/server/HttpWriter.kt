package com.example.server

import java.io.OutputStream
import java.io.PrintWriter

class HttpResponse(
    val status: Int,
    val statusText: String,
    val contentType: String = "application/json",
    val body: String = ""
)

/**
 * Static generator to output correct HTTP responses back to TCP socket stream.
 */
object HttpWriter {

    fun write(outputStream: OutputStream, response: HttpResponse) {
        val writer = PrintWriter(outputStream, false, Charsets.UTF_8)
        
        // 1. Output HTTP Status Line
        writer.print("HTTP/1.1 ${response.status} ${response.statusText}\r\n")
        
        // 2. Output Headers
        writer.print("Content-Type: ${response.contentType}\r\n")
        val bodyBytes = response.body.toByteArray(Charsets.UTF_8)
        writer.print("Content-Length: ${bodyBytes.size}\r\n")
        writer.print("Connection: close\r\n")
        // CORS Headers are optional but helpful for visual interactive clients!
        writer.print("Access-Control-Allow-Origin: *\r\n")
        writer.print("Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS\r\n")
        writer.print("Access-Control-Allow-Headers: Content-Type, Authorization\r\n")
        writer.print("\r\n") // Blank line separating headers and payload
        
        writer.flush()
        
        // 3. Write raw body bytes directly so we avoid encoding issues
        if (bodyBytes.isNotEmpty()) {
            outputStream.write(bodyBytes)
        }
        outputStream.flush()
    }
}
