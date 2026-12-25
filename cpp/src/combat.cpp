#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <limits>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "escape_office/constants.hpp"
#include "escape_office/game.hpp"

namespace escape_office {
namespace {

constexpr int kAnyColor = -1;
constexpr int kPaperColor = 5;

std::string_view calloutFor(int combo) {
  switch (combo) {
    case 3:
      return "On a roll!";
    case 5:
      return "Synergy!";
    case 8:
      return "Unstoppable!";
    case 12:
      return "Employee of the month!";
    default:
      return {};
  }
}

std::array<std::string_view, 4> lastWords(EnemyType type) {
  switch (type) {
    case EnemyType::Intern:
      return {"I'm not even paid for this.", "Is this on my CV now?",
              "I was just getting coffee...", "Tell my supervisor I tried."};
    case EnemyType::Manager:
      return {"Let's circle back on this.", "Taking this offline.",
              "I'll put time on your calendar.", "Who approved this PTO?"};
    case EnemyType::Hr:
      return {"This is going in your file.", "Per my last email...",
              "We are a family here!", "Please rate this interaction."};
    case EnemyType::Ceo:
      break;
  }
  return {"My golden parachute!", "My golden parachute!",
          "My golden parachute!", "My golden parachute!"};
}

}

const EnemyStats& statsFor(EnemyType type) {
  static constexpr EnemyStats intern{.health = 20,
                                     .speed = 3.4F,
                                     .meleeDamage = 6,
                                     .meleeCooldown = 0.8F,
                                     .koMinutes = 1,
                                     .points = 100,
                                     .drop = PickupType::Staples};
  static constexpr EnemyStats manager{.health = 50,
                                      .speed = 2.4F,
                                      .meleeDamage = 10,
                                      .meleeCooldown = 1.2F,
                                      .meleeMinutes = 3,
                                      .knockback = 0.7F,
                                      .koMinutes = 2,
                                      .points = 250,
                                      .drop = PickupType::Confetti};
  static constexpr EnemyStats hr{.health = 30,
                                 .speed = 2.2F,
                                 .memoDamage = 8,
                                 .memoCooldown = 1.6F,
                                 .memoFan = 1,
                                 .keepsDistance = true,
                                 .koMinutes = 2,
                                 .points = 200,
                                 .drop = PickupType::Coffee};
  static constexpr EnemyStats ceo{.health = 600,
                                  .speed = 2.6F,
                                  .meleeDamage = 18,
                                  .meleeCooldown = 1.0F,
                                  .memoDamage = 12,
                                  .memoCooldown = 1.4F,
                                  .memoFan = 3,
                                  .hitRadius = 0.5F,
                                  .knockback = 0.1F,
                                  .koMinutes = 5,
                                  .points = 2000,
                                  .drop = PickupType::Keycard};
  switch (type) {
    case EnemyType::Manager:
      return manager;
    case EnemyType::Hr:
      return hr;
    case EnemyType::Ceo:
      return ceo;
    case EnemyType::Intern:
      break;
  }
  return intern;
}

void Game::rewindClock(float amount) {
  const float earliest = std::min(kClockStartMinutes, minutes);
  minutes = std::max(earliest, minutes - amount);
}

bool Game::isInvulnerable() const {
  return player.mercyTimer > 0.0F || player.dashTimer > 0.0F ||
         encoreTimer > 0.0F;
}

float Game::cooldownScale() const { return encoreTimer > 0.0F ? 0.5F : 1.0F; }

bool Game::damagePlayer(int amount) {
  if (isInvulnerable()) {
    return false;
  }
  player.health = std::max(0, player.health - amount);
  player.mercyTimer = kMercySeconds;
  damageFlash = 0.35F;
  addShake(0.25F);
  play(SoundCue::Hurt);
  return true;
}

void Game::awardBonus(int points, std::string_view text) {
  score += points;
  if (encoreTimer <= 0.0F) {
    encoreMeter = kEncoreFull;
  }
  showMessage(text);
  showPopup("+" + std::to_string(points));
  burst(player.position, 60, 4.0F, kAnyColor);
  play(SoundCue::Secret);
}

void Game::knockOut(Enemy& enemy) {
  const EnemyStats& stats = statsFor(enemy.type);
  const bool boss = enemy.type == EnemyType::Ceo;
  enemy.health = 0;
  enemy.alive = false;
  enemy.windup = 0.0F;
  ++kills;
  ++combo;
  comboTimer = kComboSeconds;
  bestCombo = std::max(bestCombo, combo);
  const int points = stats.points * std::min(combo, kMaxMultiplier);
  score += points;
  rewindClock(static_cast<float>(stats.koMinutes));
  showPopup("+" + std::to_string(points) + "  -" +
            std::to_string(stats.koMinutes) + " MIN");
  if (encoreTimer <= 0.0F) {
    const bool charged = encoreMeter >= kEncoreFull;
    encoreMeter = std::min(kEncoreFull, encoreMeter + kEncorePerKo);
    if (!charged && encoreMeter >= kEncoreFull) {
      showMessage("Encore ready! Press E");
    }
  }
  pickups.push_back({stats.drop, enemy.position, true});
  burst(enemy.position, (boss ? 120 : 24) * (party ? 4 : 1), 2.5F, kAnyColor);
  addShake(boss ? 0.8F : 0.12F);
  play(SoundCue::EnemyDown);
  const std::string_view callout = calloutFor(combo);
  if (!callout.empty()) {
    showMessage(callout);
    play(SoundCue::Combo);
  }
  if (kills == kLuckyKo) {
    awardBonus(kLuckyPoints, "Lucky 13!");
  }
  const auto words = lastWords(enemy.type);
  const auto index = static_cast<std::size_t>(random() * 4.0F);
  say(words[std::min(index, words.size() - 1U)]);
  if (boss) {
    showMessage("The CEO is out of office. Grab the keycard!");
  }
}

void Game::damageEnemy(Enemy& enemy, int damage, Vec2 source, float knockback) {
  if (!enemy.alive) {
    return;
  }
  const float distance =
      std::max(0.01F, distanceBetween(enemy.position, source));
  const float push = knockback * statsFor(enemy.type).knockback;
  enemy.knock.x += ((enemy.position.x - source.x) / distance) * push;
  enemy.knock.y += ((enemy.position.y - source.y) / distance) * push;
  enemy.health -= damage;
  enemy.hurtTimer = 0.15F;
  enemy.awake = true;
  hitMarker = 0.15F;
  if (enemy.health <= 0) {
    knockOut(enemy);
    return;
  }
  burst(enemy.position, 3, 1.5F, kPaperColor);
  play(SoundCue::Hit);
}

void Game::explodePrinter(std::size_t index) {
  std::vector<std::size_t> pending{index};
  while (!pending.empty()) {
    const std::size_t current = pending.back();
    pending.pop_back();
    if (printers[current].exploded) {
      continue;
    }
    printers[current].exploded = true;
    const Vec2 center = printers[current].position;
    const auto inBlast = [this, center](Vec2 target) {
      return distanceBetween(center, target) <= kPrinterRange &&
             hasLineOfSight(center, target);
    };
    burst(center, 50, 5.0F, kPaperColor);
    addShake(0.5F);
    play(SoundCue::Explosion);
    if (!printerJoked) {
      printerJoked = true;
      showMessage("PC LOAD LETTER");
    }
    for (Enemy& enemy : enemies) {
      if (inBlast(enemy.position)) {
        damageEnemy(enemy, kPrinterEnemyDamage, center, 9.0F);
      }
    }
    if (inBlast(player.position)) {
      damagePlayer(kPrinterPlayerDamage);
    }
    for (std::size_t other = 0; other < printers.size(); ++other) {
      if (!printers[other].exploded && inBlast(printers[other].position)) {
        pending.push_back(other);
      }
    }
  }
}

void Game::revealSecret(Vec2 point) {
  const int x = static_cast<int>(std::floor(point.x));
  const int y = static_cast<int>(std::floor(point.y));
  if (tileAt(x, y) != 'S') {
    return;
  }
  float& progress =
      doorProgress[static_cast<std::size_t>(y)][static_cast<std::size_t>(x)];
  if (progress > 0.0F) {
    return;
  }
  progress = 0.001F;
  showMessage("You found a secret room!");
  play(SoundCue::Secret);
}

void Game::revealSecretsNear(Vec2 point, float reach) {
  revealSecret({point.x + reach, point.y});
  revealSecret({point.x - reach, point.y});
  revealSecret({point.x, point.y + reach});
  revealSecret({point.x, point.y - reach});
}

void Game::shoot(float angle, float range, int damage, float knockback) {
  const Vec2 direction{std::cos(angle), std::sin(angle)};
  const Vec2 origin = player.position;
  float reach = castRay(origin, angle, range);
  Enemy* enemyHit = nullptr;
  std::optional<std::size_t> printerHit;
  const auto distanceAlong = [origin, direction](Vec2 target, float radius) {
    const float dx = target.x - origin.x;
    const float dy = target.y - origin.y;
    const float along = (dx * direction.x) + (dy * direction.y);
    const float across = std::abs((dy * direction.x) - (dx * direction.y));
    return along > 0.0F && across < radius
               ? along
               : std::numeric_limits<float>::infinity();
  };
  for (Enemy& enemy : enemies) {
    const float along =
        distanceAlong(enemy.position, statsFor(enemy.type).hitRadius);
    if (enemy.alive && along < reach) {
      enemyHit = &enemy;
      reach = along;
    }
  }
  for (std::size_t index = 0; index < printers.size(); ++index) {
    const float along =
        distanceAlong(printers[index].position, kPrinterHitRadius);
    if (!printers[index].exploded && along < reach) {
      printerHit = index;
      reach = along;
    }
  }
  if (printerHit.has_value()) {
    explodePrinter(*printerHit);
  } else if (enemyHit != nullptr) {
    damageEnemy(*enemyHit, damage, origin, knockback);
  } else {
    revealSecret({origin.x + (direction.x * (reach + 0.05F)),
                  origin.y + (direction.y * (reach + 0.05F))});
    burst({origin.x + (direction.x * (reach - 0.1F)),
           origin.y + (direction.y * (reach - 0.1F))},
          1, 1.0F, kPaperColor);
  }
}

void Game::swingKeyboard() {
  player.cooldown = kKeyboardCooldown * cooldownScale();
  player.attackTimer = 0.2F;
  player.weapon = Weapon::Keyboard;
  play(SoundCue::Keyboard);
  revealSecretsNear(player.position, 1.0F);
  const auto inReach = [this](Vec2 target) {
    const float bearing =
        std::atan2(target.y - player.position.y, target.x - player.position.x) -
        player.angle;
    const float facing =
        std::abs(std::atan2(std::sin(bearing), std::cos(bearing)));
    return distanceBetween(target, player.position) <= kKeyboardRange &&
           facing < kKeyboardArc && hasLineOfSight(player.position, target);
  };
  for (Enemy& enemy : enemies) {
    if (inReach(enemy.position)) {
      damageEnemy(enemy, kKeyboardDamage, player.position, 7.0F);
    }
  }
  for (std::size_t index = 0; index < printers.size(); ++index) {
    if (inReach(printers[index].position)) {
      explodePrinter(index);
    }
  }
}

void Game::firePrimary() {
  if (player.cooldown > 0.0F) {
    return;
  }
  if (player.staples <= 0 && encoreTimer <= 0.0F) {
    swingKeyboard();
    return;
  }
  if (encoreTimer <= 0.0F) {
    --player.staples;
  }
  player.cooldown = kStaplerCooldown * cooldownScale();
  player.attackTimer = 0.08F;
  player.weapon = Weapon::Stapler;
  play(SoundCue::Stapler);
  shoot(player.angle, kStaplerRange, kStaplerDamage, 1.2F);
}

void Game::fireConfetti() {
  if (player.confettiCooldown > 0.0F) {
    return;
  }
  if (player.confetti <= 0 && encoreTimer <= 0.0F) {
    player.confettiCooldown = kConfettiCooldown;
    showMessage("Out of confetti. Managers drop more");
    play(SoundCue::Denied);
    return;
  }
  if (encoreTimer <= 0.0F) {
    --player.confetti;
  }
  player.confettiCooldown = kConfettiCooldown * cooldownScale();
  player.cooldown = std::max(player.cooldown, 0.2F);
  player.attackTimer = 0.2F;
  player.weapon = Weapon::Confetti;
  addShake(0.2F);
  play(SoundCue::Confetti);
  burst({player.position.x + std::cos(player.angle),
         player.position.y + std::sin(player.angle)},
        16, 2.5F, kAnyColor);
  for (int pellet = 0; pellet < kConfettiPellets; ++pellet) {
    const float fraction =
        static_cast<float>(pellet) / static_cast<float>(kConfettiPellets - 1);
    shoot(player.angle + ((fraction - 0.5F) * kConfettiSpread), kConfettiRange,
          kConfettiDamage, 1.4F);
  }
}

}
