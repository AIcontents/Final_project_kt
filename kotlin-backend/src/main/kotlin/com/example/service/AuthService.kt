package com.example.service

import com.example.data.Session
import com.example.data.User
import com.example.repository.SessionRepository
import com.example.repository.UserRepository
import java.security.MessageDigest
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.UUID

/**
 * Encapsulates authentication, registration, session management, and validation logic.
 */
class AuthService(
    private val userRepository: UserRepository,
    private val sessionRepository: SessionRepository
) {

    /**
     * Registers a new user. Hash password before storing for security.
     */
    fun register(username: String, password: String): User? {
        if (username.isBlank() || password.length < 4) {
            return null // Standard basic validation
        }
        val hashedPassword = hashPassword(password)
        val newUser = User(username = username, passwordHash = hashedPassword)
        val success = userRepository.save(newUser)
        return if (success) newUser else null
    }

    /**
     * Authenticates existing user and issues an authorization token.
     */
    fun login(username: String, password: String): String? {
        val user = userRepository.findByUsername(username) ?: return null
        val hashedInput = hashPassword(password)
        if (user.passwordHash != hashedInput) {
            return null
        }
        // Save and issue session token
        val token = UUID.randomUUID().toString().replace("-", "")
        val session = Session(
            token = token,
            username = user.username,
            createdAt = LocalDateTime.now().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)
        )
        sessionRepository.save(session)
        return token
    }

    /**
     * Validates an active token, returning session context if valid.
     */
    fun validateToken(token: String): Session? {
        return sessionRepository.findByToken(token)
    }

    /**
     * Destroy session on logout.
     */
    fun logout(token: String) {
        sessionRepository.deleteByToken(token)
    }

    private fun hashPassword(password: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(password.toByteArray())
        return bytes.joinToString("") { "%02x".format(it) }
    }
}
