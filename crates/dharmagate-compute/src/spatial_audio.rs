use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct ListenerPose {
    pub x: f64,
    pub z: f64,
    /// Radians; 0 faces +Z, positive rotates right.
    pub yaw: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct SoundSourcePos {
    pub x: f64,
    pub z: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct SpatialAudioResult {
    /// Stereo pan in [-1.0 (left), +1.0 (right)].
    pub pan: f64,
    /// Distance-attenuated gain in [0.0, 1.0].
    pub gain: f64,
    pub distance: f64,
    pub in_social_zone: bool,
    pub in_silence_zone: bool,
}

/// Computes directional stereo pan, distance attenuation, and Zen silence/social zone membership.
/// Modeled on WorkspaceX's `computeWorldSpatialAudio`, adapted for Zen meditation halls.
pub fn compute_zen_spatial_audio(
    listener: ListenerPose,
    source: SoundSourcePos,
    social_radius: f64,
    silence_center: Option<(f64, f64, f64)>,
) -> SpatialAudioResult {
    let dx = source.x - listener.x;
    let dz = source.z - listener.z;
    let distance = (dx * dx + dz * dz).sqrt();

    // Rotate vector into listener frame (right vector = (cos(yaw), -sin(yaw)))
    let right_x = listener.yaw.cos();
    let right_z = -listener.yaw.sin();
    let pan = if distance < 1e-6 {
        0.0
    } else {
        ((dx * right_x + dz * right_z) / distance).clamp(-1.0, 1.0)
    };

    // Smooth inverse-distance rolloff tuned for tranquil temple acoustics
    let ref_dist = 1.5_f64;
    let gain = if distance <= ref_dist {
        1.0
    } else {
        (ref_dist / (ref_dist + 0.55 * (distance - ref_dist))).clamp(0.04, 1.0)
    };

    let in_silence_zone = silence_center
        .map(|(cx, cz, r)| {
            let ldx = listener.x - cx;
            let ldz = listener.z - cz;
            (ldx * ldx + ldz * ldz).sqrt() <= r
        })
        .unwrap_or(false);

    let in_social_zone = !in_silence_zone && distance <= social_radius;

    SpatialAudioResult {
        pan,
        gain,
        distance,
        in_social_zone,
        in_silence_zone,
    }
}
