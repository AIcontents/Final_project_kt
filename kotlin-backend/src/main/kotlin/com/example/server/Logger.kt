package com.example.server

import java.io.File
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

/**
 * Handles thread-friendly server logging inside a single text file.
 * Format match: YYYY-MM-DDTHH:mm:ss METHOD PATH USER
 */
class Logger(private val logFile: File) {
    private val lock = Any()
    private val formatter = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss")

    init {
        synchronized(lock) {
            if (!logFile.exists()) {
                logFile.parentFile?.mkdirs()
                logFile.writeText("")
            }
        }
    }

    fun log(method: String, path: String, user: String?) {
        val timestamp = LocalDateTime.now().format(formatter)
        val userField = user ?: "guest"
        val logLine = "$timestamp $method $path $userField\n"
        
        synchronized(lock) {
            logFile.appendText(logLine)
            print("[LOG] $logLine") // Also printed to system out for transparency
        }
    }
}
