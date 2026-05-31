package com.example.service

import com.example.data.Message
import com.example.repository.MessageRepository

/**
 * Handles validation of incoming message creations, filtering of lists,
 * and permission checks (e.g., verifying that the action author matches message author).
 */
class MessageService(
    private val messageRepository: MessageRepository
) {

    fun listAllMessages(): List<Message> {
        return messageRepository.getAll()
    }

    fun findMessageById(id: Int): Message? {
        return messageRepository.findById(id)
    }

    fun createMessage(text: String, author: String): Message? {
        if (text.isBlank()) return null
        return messageRepository.save(text, author)
    }

    /**
     * Attempts to delete a message if requested by its author.
     * @return 0 for success, 404 if message not found, 403 if unauthorized.
     */
    fun deleteMessage(id: Int, requestedBy: String): Int {
        val msg = messageRepository.findById(id) ?: return 404
        if (!msg.author.equals(requestedBy, ignoreCase = true)) {
            return 403 // Forbidden
        }
        val success = messageRepository.delete(id)
        return if (success) 200 else 500
    }
}
