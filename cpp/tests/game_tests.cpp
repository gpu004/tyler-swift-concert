#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdlib>
#include <iostream>
#include <string_view>
#include <vector>

#include "escape_office/constants.hpp"
#include "escape_office/game.hpp"

namespace {

using escape_office::Cheat;
using escape_office::distanceBetween;
using escape_office::EnemyType;
using escape_office::Game;
using escape_office::Input;
using escape_office::kFixedDelta;
using escape_office::makeEnemy;
using escape_office::PickupType;
using escape_office::ScreenState;
using escape_office::Vec2;

int failures = 0;

void expect(bool condition, std::string_view description) {
  if (!condition) {
    std::cerr << "FAIL: " << description << '\n';
    ++failures;
  }
}

void step(Game& game, const Input& input, float seconds) {
  const int frames = static_cast<int>(std::round(seconds / kFixedDelta));
  for (int frame = 0; frame < frames; ++frame) {
    game.update(kFixedDelta, input);
  }
}

void clearFloor(Game& game) {
  game.start();
  game.enemies.clear();
  game.printers.clear();
  game.pickups.clear();
}

void duel(Game& game, EnemyType type, float distance) {
  clearFloor(game);
  game.player.position = {14.5F, 12.5F};
  game.enemies.push_back(makeEnemy(type, {14.5F + distance, 12.5F}, true));
}

Input firing() {
  Input input;
  input.fire = true;
  return input;
}

void testLevels() {
  for (std::size_t index = 0; index < escape_office::kLevelCount; ++index) {
    Game game;
    game.loadLevel(index);
    const auto field = game.flowField(game.player.position, true);
    const auto reachable = [&field](Vec2 point) {
      return field[static_cast<std::size_t>(point.y)]
                  [static_cast<std::size_t>(point.x)] >= 0;
    };
    for (const auto& row : game.level().rows) {
      expect(row.size() == static_cast<std::size_t>(escape_office::kMapSize),
             "every row has 24 columns");
    }
    for (const auto& pickup : game.pickups) {
      expect(reachable(pickup.position) != (pickup.type == PickupType::Vinyl),
             "only the vinyl is hidden");
    }
    for (const auto& enemy : game.enemies) {
      expect(reachable(enemy.position), "enemies are reachable");
    }
    expect(!game.replyAllPoints.empty(), "every floor has reply-all points");
  }
}

void testClock() {
  Game game;
  clearFloor(game);
  expect(game.clockText() == "6:30 PM", "clock starts at 6:30 PM");
  step(game, {}, 89.0F);
  expect(game.state == ScreenState::Playing, "89 idle seconds are survivable");
  step(game, {}, 2.0F);
  expect(game.state == ScreenState::Lose, "90 idle seconds lose");
  Input enter;
  enter.enter = true;
  game.update(kFixedDelta, enter);
  expect(game.state == ScreenState::Playing, "enter retries the floor");
  expect(game.player.health == 125, "a retry adds 25 health");

  game.minutes = escape_office::kConcertStartMinutes - 1.0F;
  game.loadLevel(1U);
  for (const std::string_view clock : {"7:00 PM", "6:45 PM", "6:30 PM"}) {
    game.minutes = escape_office::kConcertStartMinutes;
    game.update(kFixedDelta, {});
    game.update(kFixedDelta, enter);
    expect(game.clockText() == clock, "each retry in a row gives more time");
  }

  duel(game, EnemyType::Intern, 2.0F);
  game.minutes += 30.0F;
  step(game, firing(), 0.5F);
  expect(game.kills == 1, "the stapler knocks out an intern");
  expect(game.minutes < escape_office::kClockStartMinutes + 29.6F,
         "a KO takes a minute off the clock");
}

void testWeapons() {
  Game game;
  duel(game, EnemyType::Intern, 3.0F);
  game.update(0.0F, firing());
  expect(game.player.staples == 79, "a shot uses one staple");
  expect(game.enemies.front().health == 10, "a staple does 10 damage");

  duel(game, EnemyType::Manager, 1.2F);
  game.player.staples = 0;
  game.update(0.0F, firing());
  expect(game.enemies.front().health == 25, "the keyboard does 25 damage");

  duel(game, EnemyType::Manager, 1.0F);
  Input confetti;
  confetti.confetti = true;
  game.update(0.0F, confetti);
  expect(!game.enemies.front().alive, "close confetti flattens a manager");
  expect(game.pickups.front().type == PickupType::Confetti,
         "managers drop confetti");

  duel(game, EnemyType::Intern, 2.0F);
  Input dash;
  dash.dash = true;
  step(game, dash, 0.2F);
  expect(!game.enemies.front().alive, "the chair dash rams interns");

  duel(game, EnemyType::Manager, 5.0F);
  game.player.position.x = 13.9F;
  game.printers.push_back({{16.5F, 12.5F}, false});
  game.printers.push_back({{18.5F, 12.5F}, false});
  game.update(0.0F, firing());
  expect(game.printers.back().exploded, "printers chain");
  expect(!game.enemies.front().alive, "printer blasts hurt enemies");
}

void testDefence() {
  Game game;
  duel(game, EnemyType::Manager, 0.8F);
  step(game, {}, 0.2F);
  expect(game.player.health == 100, "melee is telegraphed");
  step(game, {}, 0.2F);
  expect(game.player.health == 90, "a quick sync does 10 damage");

  duel(game, EnemyType::Hr, 3.0F);
  game.memos.push_back({{15.2F, 12.5F}, {-7.0F, 0.0F}, 8, false, true});
  Input dodge;
  dodge.strafe = 1.0F;
  dodge.dash = true;
  step(game, dodge, 0.4F);
  expect(!game.enemies.front().alive, "a dash returns memos to sender");

  duel(game, EnemyType::Manager, 0.8F);
  game.encoreMeter = escape_office::kEncoreFull;
  Input encore = firing();
  encore.encore = true;
  game.update(kFixedDelta, encore);
  step(game, {}, 1.0F);
  expect(game.player.health == 100 && game.player.staples == 80,
         "Encore protects and saves ammo");
}

void testProgress() {
  Game game;
  clearFloor(game);
  game.player.position = {11.5F, 3.5F};
  Input forward;
  forward.forward = 1.0F;
  step(game, forward, 1.0F);
  expect(game.player.position.x > 14.0F, "doors open when walked at");

  clearFloor(game);
  game.player.position = {22.5F, 22.5F};
  step(game, {}, 3.0F);
  expect(game.message == "Need the keycard", "the exit needs the keycard");
  game.player.hasKeycard = true;
  game.player.health = 1000;
  step(game, {}, 9.5F);
  expect(game.currentLevel == 0U, "the elevator takes 10 seconds");
  step(game, {}, 1.0F);
  expect(game.currentLevel == 1U, "the elevator leads to the next floor");

  duel(game, EnemyType::Ceo, 6.0F);
  game.enemies.front().health = 300;
  game.update(kFixedDelta, {});
  expect(game.allHands && game.enemies.size() == 3U,
         "the CEO summons two interns at half health");
}

void testExitEndsTheFrame() {
  for (std::size_t level = 0; level < escape_office::kLevelCount; ++level) {
    Game game;
    game.start();
    game.loadLevel(level);
    game.player.position = {game.exit.x, game.exit.y - 1.0F};
    game.player.hasKeycard = true;
    game.player.health = 1;
    game.elevatorCalled = true;
    const int staples = game.player.staples;
    game.update(0.05F, firing());
    const bool last = level + 1U == escape_office::kLevelCount;
    expect(game.state == (last ? ScreenState::Win : ScreenState::Playing),
           "leaving a floor cannot be undone in the same frame");
    expect(game.player.staples == staples,
           "the frame that leaves a floor fires no shot");
  }
}

void testSightMatchesShots() {
  Game game;
  game.start();
  const Vec2 corner{14.95F, 3.5F};
  for (int index = 0; index < 400; ++index) {
    const float angle =
        static_cast<float>(index) / 400.0F * 2.0F * escape_office::kPi;
    const Vec2 target{corner.x + (std::cos(angle) * 6.0F),
                      corner.y + (std::sin(angle) * 6.0F)};
    const float wall = game.castRay(corner, angle, 100.0F);
    if (std::abs(wall - 6.0F) > 0.01F) {
      expect(game.hasLineOfSight(corner, target) == (wall > 6.0F),
             "sight stops at the same walls as shots");
    }
  }
}

void testEnemiesReachThePlayer() {
  for (std::size_t level = 0; level < escape_office::kLevelCount; ++level) {
    Game game;
    game.start();
    game.loadLevel(level);
    for (auto& row : game.doorProgress) {
      row.fill(1.0F);
    }
    for (auto& enemy : game.enemies) {
      enemy = makeEnemy(EnemyType::Manager, enemy.position, true);
    }
    for (int frame = 0; frame < 60 * 40 && !game.enemies.empty(); ++frame) {
      game.player.health = escape_office::kMaxHealth;
      game.minutes = escape_office::kClockStartMinutes;
      game.update(kFixedDelta, {});
      std::erase_if(game.enemies, [&game](const auto& enemy) {
        return distanceBetween(enemy.position, game.player.position) <= 0.9F;
      });
    }
    expect(game.enemies.empty(), "every enemy finds a way to the player");
  }
}

void testEasterEggs() {
  Game game;
  game.start();
  game.enemies.clear();
  game.player.position = {4.5F, 11.5F};
  game.player.angle = escape_office::kPi;
  game.update(kFixedDelta, firing());
  expect(game.message == "You found a secret room!", "shots reveal secrets");
  Input forward;
  forward.forward = 1.0F;
  step(game, forward, 1.0F);
  expect(game.vinyls == 1, "the secret room holds a vinyl");

  duel(game, EnemyType::Intern, 2.0F);
  game.kills = 12;
  step(game, firing(), 0.4F);
  expect(game.score == 1400, "the thirteenth KO is lucky");

  Input cheat;
  cheat.cheat = Cheat::Party;
  game.update(kFixedDelta, cheat);
  expect(game.party, "party mode toggles");
}

Input botInput(const Game& game) {
  Input input;
  input.enter = game.state != ScreenState::Playing;
  const Vec2 position = game.player.position;
  const Vec2 path = escape_office::flowDirection(
      game.flowField(game.objective().target, true), position);
  Vec2 aim{position.x + path.x, position.y + path.y};
  float nearest = 100.0F;
  for (const auto& enemy : game.enemies) {
    const float distance = distanceBetween(enemy.position, position);
    if (enemy.alive && distance < nearest &&
        game.hasLineOfSight(position, enemy.position)) {
      nearest = distance;
      aim = enemy.position;
    }
  }
  const float bearing = std::remainder(
      std::atan2(aim.y - position.y, aim.x - position.x) - game.player.angle,
      2.0F * escape_office::kPi);
  input.mouseTurn = std::clamp(bearing, -0.1F, 0.1F);
  const bool aimed =
      nearest < 100.0F && std::abs(bearing) < 0.35F / std::max(1.0F, nearest);
  input.fire = aimed;
  input.confetti = aimed && nearest < 3.0F && game.player.confetti > 0;
  input.dash = nearest < 1.2F;
  input.encore = nearest < 100.0F;
  const float angle = game.player.angle + input.mouseTurn;
  input.forward = (path.x * std::cos(angle)) + (path.y * std::sin(angle));
  input.strafe = (path.y * std::cos(angle)) - (path.x * std::sin(angle));
  return input;
}

void testFullRun() {
  Game game;
  for (int frame = 0; frame < 60 * 900 && game.state != ScreenState::Win;
       ++frame) {
    game.update(kFixedDelta, botInput(game));
  }
  expect(game.state == ScreenState::Win, "a simple bot can win the game");
}

}

int main() {
  testLevels();
  testClock();
  testWeapons();
  testDefence();
  testProgress();
  testExitEndsTheFrame();
  testSightMatchesShots();
  testEnemiesReachThePlayer();
  testEasterEggs();
  testFullRun();
  if (failures != 0) {
    std::cerr << failures << " test(s) failed\n";
    return EXIT_FAILURE;
  }
  std::cout << "All Escape the Office tests passed\n";
  return EXIT_SUCCESS;
}
