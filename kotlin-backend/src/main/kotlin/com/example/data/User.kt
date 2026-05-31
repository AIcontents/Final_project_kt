package com.example.data

import kotlinx.serialization.Serializable

/**
 * Represents a registered user in the system.
 */
@Serializable
data class User(
    val username: String,
    val passwordHash: String // Stored as a simple hash for safety
)
