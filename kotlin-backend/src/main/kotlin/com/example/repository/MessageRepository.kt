package com.example.repository

import com.example.data.Message
import java.io.File
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/**
 * Handles persistence and operations on Messages inside a JSON file.
 * Automatically handles sequential ID generation and thread safety.
 */
class MessageRepository(private val file: File) {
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

    fun getAll(): List<Message> {
        synchronized(lock) {
            if (!file.exists()) return emptyList()
            val text = file.readText()
            return if (text.isBlank()) emptyList() else try {
                json.decodeFromString<List<Message>>(text)
            } catch (e: Exception) {
                emptyList()
            }
        }
    }

    fun findById(id: Int): Message? {
        return getAll().find { it.id == id }
    }

    fun save(text: String, author: String): Message {
        synchronized(lock) {
            val messages = getAll().toMutableList()
            // Sequential dynamic ID generation
            val nextId = (messages.map { it.id }.maxOrNull() ?: 0) + 1
            val timestamp = LocalDateTime.now().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)
            
            val message = Message(
                id = nextId,
                author = author,
                text = text,
                createdAt = timestamp
            )
            messages.add(message)
            file.writeText(json.encodeToString(messages))
            return message
        }
    }

    fun delete(id: Int): Boolean {
        synchronized(lock) {
            val messages = getAll().toMutableList()
            val initialSize = messages.size
            messages.removeIf { it.id == id }
            if (messages.size < initialSize) {
                file.writeText(json.encodeToString(messages))
                return true
            }
            return false
        }
    }
}
