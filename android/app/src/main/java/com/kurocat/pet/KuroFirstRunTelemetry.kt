package com.kurocat.pet

import android.content.Context

/**
 * Upstream first-run activation telemetry is disabled in KuroCat-2K so derivative
 * installs never ping `kurocat.org` or report client UIDs to the upstream server.
 */
object KuroFirstRunTelemetry {
    fun initAndMaybeReport(@Suppress("UNUSED_PARAMETER") ctx: Context) {
        // Intentionally disabled in KuroCat-2K.
    }
}
