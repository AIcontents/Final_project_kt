package com.example.data

import kotlinx.serialization.Serializable

/**
 * Represents an active authenticated session.
 */
@Serializable
data class Session(
    val token: String,
    val username: String,
    val createdAt: String
)
