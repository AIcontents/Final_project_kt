package com.example.data

import kotlinx.serialization.Serializable

/**
 * Represents a chat message created by an authenticated user.
 */
@Serializable
data class Message(
    val id: Int,
    val author: String,
    val text: String,
    val createdAt: String
)
