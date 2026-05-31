package com.example.repository

import com.example.data.Session
import java.io.File
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/**
 * Handles persistence of authenticated user sessions inside a JSON file.
 * Thread-safe synchronization ensures clean parallel updates.
 */
class SessionRepository(private val file: File) {
    private val lock = Any()
    private val json = Json { prettyPrint = true; ignoreUnknownKeys = true }

    init {
        synchronized(lock) {
            if (!file.exists()) {
                file.parentFile?.mkdirs()
                file.writeText("[]")
            }
        }
    }

    fun getAll(): List<Session> {
        synchronized(lock) {
            if (!file.exists()) return emptyList()
            val text = file.readText()
            return if (text.isBlank()) emptyList() else try {
                json.decodeFromString<List<Session>>(text)
            } catch (e: Exception) {
                emptyList()
            }
        }
    }

    fun findByToken(token: String): Session? {
        return getAll().find { it.token == token }
    }

    fun save(session: Session) {
        synchronized(lock) {
            val sessions = getAll().toMutableList()
            // Remove previous sessions for this user to avoid duplication
            sessions.removeIf { it.username.equals(session.username, ignoreCase = true) }
            sessions.add(session)
            file.writeText(json.encodeToString(sessions))
        }
    }

    fun deleteByToken(token: String) {
        synchronized(lock) {
            val sessions = getAll().toMutableList()
            if (sessions.removeIf { it.token == token }) {
                file.writeText(json.encodeToString(sessions))
            }
        }
    }
}
