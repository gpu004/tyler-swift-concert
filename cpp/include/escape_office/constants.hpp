#pragma once

#include <cstddef>
#include <numbers>

namespace escape_office {

inline constexpr int kFramebufferWidth = 320;
inline constexpr int kFramebufferHeight = 200;
inline constexpr int kViewHeight = 160;
inline constexpr int kMapSize = 24;
inline constexpr std::size_t kLevelCount = 5;
inline constexpr float kPi = std::numbers::pi_v<float>;
inline constexpr float kFieldOfView = 75.0F * kPi / 180.0F;
inline constexpr float kMouseSensitivity = 0.0075F;
inline constexpr float kFixedDelta = 1.0F / 60.0F;

inline constexpr float kClockStartMinutes = 18.0F * 60.0F + 30.0F;
inline constexpr float kConcertStartMinutes = 20.0F * 60.0F;
inline constexpr float kRetryLatestMinutes = 19.0F * 60.0F + 15.0F;
inline constexpr float kGameMinutesPerSecond = 1.0F;
inline constexpr float kClockWarningMinutes = 15.0F;
inline constexpr float kBraceletMinutes = 10.0F;
inline constexpr float kBackstageMinutes = 40.0F;
inline constexpr float kFrontRowMinutes = 20.0F;
inline constexpr float kFloorSeatsMinutes = 5.0F;
inline constexpr int kSpareMinutePoints = 100;

inline constexpr int kMaxHealth = 100;
inline constexpr int kStartingStaples = 80;
inline constexpr int kMaxStaples = 200;
inline constexpr int kStartingConfetti = 6;
inline constexpr int kMaxConfetti = 20;
inline constexpr float kPlayerSpeed = 5.0F;
inline constexpr float kPlayerTurnSpeed = 2.8F;
inline constexpr float kRetryMinutesStep = 15.0F;
inline constexpr int kRetryHealthStep = 25;
inline constexpr int kRetryMaxHealth = 200;
inline constexpr float kMercySeconds = 0.4F;
inline constexpr int kFloorClearHealth = 40;
inline constexpr float kBodyRadius = 0.25F;
inline constexpr float kPickupRange = 0.8F;

inline constexpr int kStaplerDamage = 10;
inline constexpr float kStaplerCooldown = 0.14F;
inline constexpr float kStaplerRange = 16.0F;
inline constexpr int kKeyboardDamage = 25;
inline constexpr float kKeyboardCooldown = 0.4F;
inline constexpr float kKeyboardRange = 1.6F;
inline constexpr float kKeyboardArc = 0.8F;
inline constexpr int kConfettiPellets = 8;
inline constexpr float kConfettiSpread = 0.36F;
inline constexpr int kConfettiDamage = 10;
inline constexpr float kConfettiCooldown = 0.65F;
inline constexpr float kConfettiRange = 9.0F;
inline constexpr float kPrinterHitRadius = 0.4F;

inline constexpr float kDashSpeed = 14.0F;
inline constexpr float kDashSeconds = 0.2F;
inline constexpr float kDashCooldown = 0.9F;
inline constexpr int kDashDamage = 20;
inline constexpr float kDashRange = 0.8F;

inline constexpr float kComboSeconds = 4.0F;
inline constexpr int kMaxMultiplier = 8;
inline constexpr int kEncoreFull = 100;
inline constexpr int kEncorePerKo = 10;
inline constexpr float kEncoreSeconds = 6.0F;
inline constexpr float kEncoreSpeed = 1.25F;

inline constexpr int kCoffeeHealth = 25;
inline constexpr int kStaplesAmmo = 20;
inline constexpr int kConfettiAmmo = 3;

inline constexpr float kPrinterRange = 2.5F;
inline constexpr int kPrinterEnemyDamage = 60;
inline constexpr int kPrinterPlayerDamage = 15;

inline constexpr float kDoorOpenSeconds = 0.25F;
inline constexpr float kDoorRange = 1.8F;
inline constexpr float kDoorCloseRange = 1.0F;
inline constexpr float kExitRange = 1.2F;
inline constexpr float kElevatorSeconds = 10.0F;
inline constexpr float kElevatorWaveSeconds = 5.0F;
inline constexpr float kSightRange = 12.0F;
inline constexpr float kMeleeRange = 0.9F;
inline constexpr float kMeleeReach = 1.2F;
inline constexpr float kMeleeWindup = 0.3F;
inline constexpr float kEnemySpacing = 0.6F;
inline constexpr float kMemoSpeed = 7.0F;
inline constexpr float kMemoRadius = 0.2F;
inline constexpr float kMemoFanStep = 0.22F;
inline constexpr int kAllHandsFan = 5;
inline constexpr float kReturnRange = 0.9F;
inline constexpr int kReturnedMemoDamage = 40;
inline constexpr float kHrPreferredDistance = 4.0F;
inline constexpr float kSummonSeconds = 6.0F;
inline constexpr int kSummonCount = 2;
inline constexpr int kSummonMaxInterns = 6;
inline constexpr float kKnockbackDecay = 8.0F;
inline constexpr float kMessageSeconds = 2.5F;
inline constexpr float kIdleSeconds = 13.0F;
inline constexpr std::size_t kMaxParticles = 400;
inline constexpr std::size_t kMaxPopups = 5;

inline constexpr int kLuckyKo = 13;
inline constexpr int kLuckyPoints = 1300;
inline constexpr int kVinylPoints = 1300;
inline constexpr int kCatHealth = 13;

}
