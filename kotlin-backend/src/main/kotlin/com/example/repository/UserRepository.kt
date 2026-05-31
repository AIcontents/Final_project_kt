package com.example.repository

import com.example.data.User
import java.io.File
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/**
 * Handles persistence of User objects inside a JSON file.
 * Thread-safe synchronization ensures clean parallel updates.
 */
class UserRepository(private val file: File) {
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

    fun getAll(): List<User> {
        synchronized(lock) {
            if (!file.exists()) return emptyList()
            val text = file.readText()
            return if (text.isBlank()) emptyList() else try {
                json.decodeFromString<List<User>>(text)
            } catch (e: Exception) {
                emptyList()
            }
        }
    }

    fun findByUsername(username: String): User? {
        return getAll().find { it.username.equals(username, ignoreCase = true) }
    }

    fun save(user: User): Boolean {
        synchronized(lock) {
            val users = getAll().toMutableList()
            if (users.any { it.username.equals(user.username, ignoreCase = true) }) {
                return false // Already exists
            }
            users.add(user)
            val text = json.encodeToString(users)
            file.writeText(text)
            return true
        }
    }
}
