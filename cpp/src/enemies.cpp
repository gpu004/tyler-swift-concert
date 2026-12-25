#include <algorithm>
#include <cmath>
#include <cstddef>
#include <string>
#include <vector>

#include "escape_office/constants.hpp"
#include "escape_office/game.hpp"

namespace escape_office {
namespace {

constexpr int kAnyColor = -1;
constexpr int kPaperColor = 5;

}

Enemy makeEnemy(EnemyType type, Vec2 position, bool awake) {
  Enemy enemy;
  enemy.type = type;
  enemy.position = position;
  enemy.health = statsFor(type).health;
  enemy.memoCooldown = statsFor(type).memoCooldown * 0.5F;
  enemy.awake = awake;
  return enemy;
}

void Game::spawnIntern(Vec2 point) {
  enemies.push_back(makeEnemy(EnemyType::Intern, point, true));
  burst(point, 14, 2.0F, kAnyColor);
}

void Game::replyAll() {
  for (const Vec2 point : replyAllPoints) {
    spawnIntern(point);
  }
  addShake(0.3F);
  play(SoundCue::Alarm);
}

void Game::throwMemos(Enemy& enemy) {
  const EnemyStats& stats = statsFor(enemy.type);
  const float aim = std::atan2(player.position.y - enemy.position.y,
                               player.position.x - enemy.position.x);
  const int count =
      enemy.type == EnemyType::Ceo && allHands ? kAllHandsFan : stats.memoFan;
  enemy.memoCooldown = stats.memoCooldown;
  enemy.attackTimer = 0.3F;
  play(SoundCue::Memo);
  for (int index = 0; index < count; ++index) {
    const float offset =
        static_cast<float>(index) - (static_cast<float>(count - 1) / 2.0F);
    const float angle = aim + (offset * kMemoFanStep);
    memos.push_back(
        {enemy.position,
         {std::cos(angle) * kMemoSpeed, std::sin(angle) * kMemoSpeed},
         stats.memoDamage,
         false,
         true});
  }
}

void Game::strike(Enemy& enemy, float distance, bool sees) {
  const EnemyStats& stats = statsFor(enemy.type);
  enemy.meleeCooldown = stats.meleeCooldown;
  enemy.attackTimer = 0.25F;
  if (!sees || distance > kMeleeReach || !damagePlayer(stats.meleeDamage)) {
    return;
  }
  if (stats.meleeMinutes > 0) {
    minutes += static_cast<float>(stats.meleeMinutes);
    showMessage("\"Got a minute for a quick sync?\" +" +
                std::to_string(stats.meleeMinutes) + " min");
  }
}

void Game::attack(Enemy& enemy, float distance, bool sees, float deltaSeconds) {
  const EnemyStats& stats = statsFor(enemy.type);
  if (enemy.windup > 0.0F) {
    enemy.windup -= deltaSeconds;
    if (enemy.windup <= 0.0F) {
      strike(enemy, distance, sees);
    }
    return;
  }
  if (stats.meleeDamage > 0 && sees && distance <= kMeleeRange &&
      enemy.meleeCooldown <= 0.0F) {
    enemy.windup = kMeleeWindup;
    return;
  }
  if (stats.memoDamage > 0 && sees && distance > kMeleeRange &&
      enemy.memoCooldown <= 0.0F) {
    throwMemos(enemy);
  }
}

Vec2 Game::chaseDirection(const Enemy& enemy, float distance, bool sees,
                          const Grid<int>& field) const {
  const float length = std::max(0.01F, distance);
  const Vec2 toward{(player.position.x - enemy.position.x) / length,
                    (player.position.y - enemy.position.y) / length};
  if (sees && statsFor(enemy.type).keepsDistance &&
      distance < kHrPreferredDistance + 0.5F) {
    const float side =
        std::sin((time * 1.5F) + enemy.memoCooldown) > 0.0F ? 0.7F : -0.7F;
    const float away = distance < kHrPreferredDistance - 0.5F ? 0.7F : 0.0F;
    return {(-toward.y * side) - (toward.x * away),
            (toward.x * side) - (toward.y * away)};
  }
  if (sees && distance <= kMeleeRange * 0.8F) {
    return {};
  }
  return sees && hasClearPath(enemy.position, player.position)
             ? toward
             : flowDirection(field, enemy.position);
}

void Game::updateCeo(float deltaSeconds) {
  if (!allHands) {
    allHands = true;
    summonTimer = 0.0F;
    showMessage("All-hands meeting!");
    addShake(0.5F);
    play(SoundCue::Alarm);
  }
  summonTimer -= deltaSeconds;
  if (summonTimer > 0.0F || replyAllPoints.empty()) {
    return;
  }
  summonTimer = kSummonSeconds;
  for (int index = 0; index < kSummonCount; ++index) {
    const auto living = std::ranges::count_if(enemies, [](const Enemy& enemy) {
      return enemy.type == EnemyType::Intern && enemy.alive;
    });
    if (living < kSummonMaxInterns) {
      spawnIntern(replyAllPoints[summonCount % replyAllPoints.size()]);
      ++summonCount;
    }
  }
}

void Game::separateEnemies() {
  for (std::size_t first = 0; first < enemies.size(); ++first) {
    for (std::size_t second = first + 1U; second < enemies.size(); ++second) {
      const Enemy& enemy = enemies[first];
      Enemy& other = enemies[second];
      const float distance = distanceBetween(enemy.position, other.position);
      if (!enemy.alive || !other.alive || !enemy.awake || !other.awake ||
          distance >= kEnemySpacing) {
        continue;
      }
      const float push = kEnemySpacing - distance;
      Vec2 offset{push, 0.0F};
      if (distance >= 0.01F) {
        offset = {(other.position.x - enemy.position.x) / distance * push,
                  (other.position.y - enemy.position.y) / distance * push};
      }
      moveBody(other.position, offset);
    }
  }
}

void Game::updateEnemy(Enemy& enemy, const Grid<int>& field,
                       float deltaSeconds) {
  enemy.hurtTimer = std::max(0.0F, enemy.hurtTimer - deltaSeconds);
  enemy.attackTimer = std::max(0.0F, enemy.attackTimer - deltaSeconds);
  if (std::abs(enemy.knock.x) + std::abs(enemy.knock.y) > 0.05F) {
    moveBody(enemy.position,
             {enemy.knock.x * deltaSeconds, enemy.knock.y * deltaSeconds});
    const float decay = std::max(0.0F, 1.0F - (kKnockbackDecay * deltaSeconds));
    enemy.knock.x *= decay;
    enemy.knock.y *= decay;
  }
  if (!enemy.alive) {
    return;
  }
  enemy.meleeCooldown = std::max(0.0F, enemy.meleeCooldown - deltaSeconds);
  enemy.memoCooldown = std::max(0.0F, enemy.memoCooldown - deltaSeconds);
  const float distance = distanceBetween(player.position, enemy.position);
  const bool sees =
      distance < kSightRange && hasLineOfSight(enemy.position, player.position);
  enemy.awake = enemy.awake || sees;
  if (!enemy.awake) {
    return;
  }
  if (enemy.windup <= 0.0F) {
    const Vec2 move = chaseDirection(enemy, distance, sees, field);
    const float step = statsFor(enemy.type).speed * deltaSeconds;
    if (move.x != 0.0F || move.y != 0.0F) {
      moveBody(enemy.position, {move.x * step, move.y * step});
      enemy.walkPhase += step * 2.0F;
    }
  }
  attack(enemy, distance, sees, deltaSeconds);
}

void Game::updateEnemies(float deltaSeconds) {
  const Grid<int> field = flowField(player.position, false);
  bool meeting = false;
  for (Enemy& enemy : enemies) {
    updateEnemy(enemy, field, deltaSeconds);
    meeting = meeting ||
              (enemy.type == EnemyType::Ceo && enemy.alive && enemy.awake &&
               enemy.health <= statsFor(enemy.type).health / 2);
  }
  if (meeting) {
    updateCeo(deltaSeconds);
  }
  separateEnemies();
}

void Game::returnToSender(Memo& memo) const {
  float angle = std::atan2(-memo.velocity.y, -memo.velocity.x);
  float nearest = kSightRange;
  for (const Enemy& enemy : enemies) {
    const float distance = distanceBetween(enemy.position, memo.position);
    if (enemy.alive && statsFor(enemy.type).memoDamage > 0 &&
        distance < nearest) {
      nearest = distance;
      angle = std::atan2(enemy.position.y - memo.position.y,
                         enemy.position.x - memo.position.x);
    }
  }
  memo.returned = true;
  memo.velocity = {std::cos(angle) * kMemoSpeed * 2.0F,
                   std::sin(angle) * kMemoSpeed * 2.0F};
}

void Game::updateMemos(float deltaSeconds) {
  for (Memo& memo : memos) {
    const Vec2 before = memo.position;
    memo.position.x += memo.velocity.x * deltaSeconds;
    memo.position.y += memo.velocity.y * deltaSeconds;
    if (isSolid(memo.position)) {
      memo.active = false;
      burst(before, 3, 1.0F, kPaperColor);
      continue;
    }
    if (memo.returned) {
      const auto target =
          std::ranges::find_if(enemies, [&memo](const Enemy& enemy) {
            return enemy.alive &&
                   distanceBetween(enemy.position, memo.position) <
                       statsFor(enemy.type).hitRadius;
          });
      if (target != enemies.end()) {
        memo.active = false;
        damageEnemy(*target, kReturnedMemoDamage, player.position, 6.0F);
      }
      continue;
    }
    const float distance = distanceBetween(memo.position, player.position);
    if (player.dashTimer > 0.0F && distance < kReturnRange) {
      returnToSender(memo);
      showPopup("RETURN TO SENDER");
      play(SoundCue::Combo);
    } else if (distance < kMemoRadius + kBodyRadius) {
      memo.active = false;
      damagePlayer(memo.damage);
    }
  }
  std::erase_if(memos, [](const Memo& memo) { return !memo.active; });
}

}
