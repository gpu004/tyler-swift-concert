#include "escape_office/game.hpp"

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "escape_office/constants.hpp"

namespace escape_office {
namespace {

constexpr int kAnyColor = -1;
constexpr int kConfettiColors = 5;

void countDown(float& timer, float deltaSeconds) {
  timer = std::max(0.0F, timer - deltaSeconds);
}

}

Game::Game() { loadLevel(0U); }

const LevelDefinition& Game::level() const {
  return levelDefinitions()[currentLevel];
}

void Game::play(SoundCue cue) { sounds_.push_back(cue); }

std::vector<SoundCue> Game::takeSounds() { return std::exchange(sounds_, {}); }

void Game::showMessage(std::string_view text) {
  message = text;
  messageTimer = kMessageSeconds;
}

void Game::say(std::string_view text) {
  if (messageTimer <= 0.0F) {
    showMessage(text);
  }
}

void Game::showPopup(std::string text) {
  popups.insert(popups.begin(), Popup{std::move(text), 1.0F});
  if (popups.size() > kMaxPopups) {
    popups.pop_back();
  }
}

void Game::addShake(float amount) { shake = std::max(shake, amount); }

float Game::random() {
  seed_ = (seed_ * 1664525U) + 1013904223U;
  return static_cast<float>(seed_ >> 8U) / 16777216.0F;
}

void Game::burst(Vec2 point, int count, float speed, int color) {
  for (int index = 0; index < count && particles.size() < kMaxParticles;
       ++index) {
    const float angle = random() * kPi * 2.0F;
    const float push = speed * (0.3F + (random() * 0.7F));
    Particle particle;
    particle.position = point;
    particle.height = 0.35F + (random() * 0.3F);
    particle.velocity = {std::cos(angle) * push, std::sin(angle) * push};
    particle.rise = 0.8F + (random() * 2.0F);
    particle.life = 0.5F + (random() * 0.7F);
    particle.color = color == kAnyColor
                         ? static_cast<int>(random() * kConfettiColors)
                         : color;
    particles.push_back(particle);
  }
}

void Game::loadLevel(std::size_t levelIndex) {
  currentLevel = std::min(levelIndex, kLevelCount - 1U);
  Player fresh;
  fresh.health = player.health;
  fresh.staples = player.staples;
  fresh.confetti = player.confetti;
  player = fresh;
  enemies.clear();
  pickups.clear();
  printers.clear();
  memos.clear();
  particles.clear();
  popups.clear();
  replyAllPoints.clear();
  doorProgress = {};
  for (std::size_t y = 0; y < map.size(); ++y) {
    for (std::size_t x = 0; x < map[y].size(); ++x) {
      const char symbol = level().rows[y][x];
      const Vec2 center{static_cast<float>(x) + 0.5F,
                        static_cast<float>(y) + 0.5F};
      const auto addEnemy = [this, center](EnemyType type) {
        enemies.push_back(makeEnemy(type, center, false));
      };
      const auto addPickup = [this, center](PickupType type) {
        pickups.push_back({type, center, true});
      };
      map[y][x] = '.';
      switch (symbol) {
        case 'P':
          player.position = center;
          break;
        case 'i':
          addEnemy(EnemyType::Intern);
          break;
        case 'm':
          addEnemy(EnemyType::Manager);
          break;
        case 'h':
          addEnemy(EnemyType::Hr);
          break;
        case 'b':
          addEnemy(EnemyType::Ceo);
          break;
        case 'c':
          addPickup(PickupType::Coffee);
          break;
        case 's':
          addPickup(PickupType::Staples);
          break;
        case 'a':
          addPickup(PickupType::Confetti);
          break;
        case 'k':
          addPickup(PickupType::Keycard);
          break;
        case 'f':
          addPickup(PickupType::Bracelet);
          break;
        case 'v':
          addPickup(PickupType::Vinyl);
          break;
        case 'n':
          addPickup(PickupType::Cat);
          break;
        case 'x':
          printers.push_back({center, false});
          break;
        case 'r':
          replyAllPoints.push_back(center);
          break;
        case 'E':
          exit = center;
          map[y][x] = symbol;
          break;
        default:
          map[y][x] = symbol;
          break;
      }
    }
  }
  combo = 0;
  comboTimer = 0.0F;
  encoreTimer = 0.0F;
  elevatorCalled = false;
  elevatorTimer = 0.0F;
  allHands = false;
  summonTimer = 0.0F;
  summonCount = 0;
  damageFlash = 0.0F;
  pickupFlash = 0.0F;
  hitMarker = 0.0F;
  shake = 0.0F;
  checkpoint = {player.staples, player.confetti, minutes, score, kills, vinyls};
  showMessage(level().name);
}

void Game::start() {
  player = {};
  minutes = kClockStartMinutes;
  kills = 0;
  score = 0;
  retries = 0;
  bestCombo = 0;
  vinyls = 0;
  printerJoked = false;
  encoreMeter = 0;
  loadLevel(0U);
  state = ScreenState::Playing;
}

void Game::retryLevel() {
  ++retries;
  player.health =
      std::min(kRetryMaxHealth, kMaxHealth + (retries * kRetryHealthStep));
  player.staples = std::max(kStartingStaples, checkpoint.staples);
  player.confetti = std::max(kStartingConfetti, checkpoint.confetti);
  const float latest = kRetryLatestMinutes -
                       (static_cast<float>(retries - 1) * kRetryMinutesStep);
  minutes = std::max(kClockStartMinutes, std::min(latest, checkpoint.minutes));
  score = checkpoint.score;
  kills = checkpoint.kills;
  vinyls = checkpoint.vinyls;
  loadLevel(currentLevel);
  state = ScreenState::Playing;
}

void Game::setScreenshotState(ScreenState screen, std::size_t levelIndex) {
  start();
  loadLevel(levelIndex);
  state = screen;
  if (screen == ScreenState::Lose) {
    lossReason = "The show started without you.";
  }
}

float Game::minutesLeft() const { return kConcertStartMinutes - minutes; }

std::string Game::clockText() const {
  const int whole = static_cast<int>(std::floor(minutes));
  const int hour = (whole / 60) % 12;
  const int minute = whole % 60;
  return std::to_string(hour == 0 ? 12 : hour) + (minute < 10 ? ":0" : ":") +
         std::to_string(minute) + " PM";
}

std::string Game::seatsText() const {
  if (vinyls >= static_cast<int>(kLevelCount)) {
    return "On stage";
  }
  if (minutesLeft() >= kBackstageMinutes) {
    return "Backstage";
  }
  if (minutesLeft() >= kFrontRowMinutes) {
    return "Front row";
  }
  return minutesLeft() >= kFloorSeatsMinutes ? "Floor seats" : "Nosebleeds";
}

float Game::encoreFraction() const {
  return encoreTimer > 0.0F ? encoreTimer / kEncoreSeconds
                            : static_cast<float>(encoreMeter) /
                                  static_cast<float>(kEncoreFull);
}

int Game::musicIntensity() const {
  if (state != ScreenState::Playing) {
    return state == ScreenState::Win ? 3 : 0;
  }
  if (encoreTimer > 0.0F || party) {
    return 3;
  }
  return combo >= 3 || minutesLeft() < kClockWarningMinutes ? 2 : 1;
}

Objective Game::objective() const {
  if (elevatorCalled) {
    const int seconds = static_cast<int>(std::ceil(elevatorTimer));
    return {seconds > 0
                ? "Hold out for the elevator: " + std::to_string(seconds)
                : "Get in the elevator!",
            exit};
  }
  if (player.hasKeycard) {
    return {"Get to the " + std::string(level().exitName), exit};
  }
  for (const Pickup& pickup : pickups) {
    if (pickup.type == PickupType::Keycard && pickup.active) {
      return {"Grab the keycard", pickup.position};
    }
  }
  for (const Enemy& enemy : enemies) {
    if (enemy.type == EnemyType::Ceo && enemy.alive) {
      return {"Take down the CEO", enemy.position};
    }
  }
  return {"Get out", exit};
}

void Game::lose(std::string_view reason) {
  state = ScreenState::Lose;
  lossReason = reason;
  play(SoundCue::Lose);
}

void Game::completeLevel() {
  if (currentLevel + 1U < kLevelCount) {
    retries = 0;
    player.health = std::max(
        player.health, std::min(kMaxHealth, player.health + kFloorClearHealth));
    loadLevel(currentLevel + 1U);
    play(SoundCue::Level);
    return;
  }
  const int spare = static_cast<int>(std::floor(minutesLeft()));
  score += std::max(0, spare) * kSpareMinutePoints;
  bestScore = std::max(bestScore, score);
  state = ScreenState::Win;
  play(SoundCue::Win);
}

void Game::updateDoors(float deltaSeconds) {
  for (std::size_t y = 0; y < map.size(); ++y) {
    for (std::size_t x = 0; x < map[y].size(); ++x) {
      float& progress = doorProgress[y][x];
      if (map[y][x] == 'D' && progress <= 0.0F) {
        const float dx = static_cast<float>(x) + 0.5F - player.position.x;
        const float dy = static_cast<float>(y) + 0.5F - player.position.y;
        const float distance = std::hypot(dx, dy);
        const float facing =
            (std::cos(player.angle) * dx) + (std::sin(player.angle) * dy);
        if (distance <= kDoorCloseRange ||
            (distance <= kDoorRange && facing > distance * 0.5F)) {
          progress = 0.001F;
          play(SoundCue::Door);
        }
      }
      if (progress > 0.0F) {
        progress = std::min(1.0F, progress + (deltaSeconds / kDoorOpenSeconds));
      }
    }
  }
}

void Game::updateElevator(float deltaSeconds) {
  if (elevatorTimer <= 0.0F) {
    return;
  }
  const float before = elevatorTimer;
  countDown(elevatorTimer, deltaSeconds);
  if (before > kElevatorWaveSeconds && elevatorTimer <= kElevatorWaveSeconds) {
    replyAll();
  }
  if (elevatorTimer <= 0.0F) {
    showMessage("Ding! Going down.");
    play(SoundCue::Level);
  }
}

bool Game::takeExit() {
  if (level().exitName != "elevator" ||
      (elevatorCalled && elevatorTimer <= 0.0F)) {
    completeLevel();
    return true;
  }
  if (!elevatorCalled) {
    elevatorCalled = true;
    elevatorTimer = kElevatorSeconds;
    showMessage("Elevator called. Hold them off!");
    replyAll();
  }
  return false;
}

bool Game::leavesFloor() {
  if (distanceBetween(exit, player.position) > kExitRange) {
    return false;
  }
  if (player.hasKeycard) {
    return takeExit();
  }
  if (messageTimer <= 0.0F) {
    showMessage("Need the keycard");
    play(SoundCue::Denied);
  }
  return false;
}

bool Game::applyPickup(PickupType type) {
  switch (type) {
    case PickupType::Coffee:
      if (player.health >= kMaxHealth) {
        return false;
      }
      player.health = std::min(kMaxHealth, player.health + kCoffeeHealth);
      break;
    case PickupType::Staples:
      if (player.staples >= kMaxStaples) {
        return false;
      }
      player.staples = std::min(kMaxStaples, player.staples + kStaplesAmmo);
      break;
    case PickupType::Confetti:
      if (player.confetti >= kMaxConfetti) {
        return false;
      }
      player.confetti = std::min(kMaxConfetti, player.confetti + kConfettiAmmo);
      break;
    case PickupType::Keycard:
      player.hasKeycard = true;
      showMessage("Reply-all! Run for the " + std::string(level().exitName) +
                  "!");
      replyAll();
      break;
    case PickupType::Bracelet:
      rewindClock(kBraceletMinutes);
      showMessage("Friendship bracelet! -10 minutes");
      break;
    case PickupType::Vinyl:
      ++vinyls;
      awardBonus(kVinylPoints, "Golden vinyl! " + std::to_string(vinyls) +
                                   " of " + std::to_string(kLevelCount));
      break;
    case PickupType::Cat:
      player.health += kCatHealth;
      showMessage("The office cat approves. +13 health");
      play(SoundCue::Meow);
      break;
  }
  return true;
}

void Game::collectPickups() {
  for (Pickup& pickup : pickups) {
    if (pickup.active &&
        distanceBetween(pickup.position, player.position) <= kPickupRange &&
        hasLineOfSight(player.position, pickup.position) &&
        applyPickup(pickup.type)) {
      pickup.active = false;
      pickupFlash = 0.2F;
      play(SoundCue::Pickup);
    }
  }
}

void Game::dashPlayer(float deltaSeconds) {
  const float distance = kDashSpeed * std::min(deltaSeconds, player.dashTimer);
  moveBody(player.position, {player.dashDirection.x * distance,
                             player.dashDirection.y * distance});
  revealSecretsNear(player.position, 0.5F);
  for (Enemy& enemy : enemies) {
    if (enemy.alive && enemy.hurtTimer <= 0.0F &&
        distanceBetween(enemy.position, player.position) <= kDashRange) {
      damageEnemy(enemy, kDashDamage, player.position, 6.0F);
      addShake(0.2F);
    }
  }
}

void Game::movePlayer(const Input& input, float deltaSeconds) {
  player.angle +=
      (input.turn * kPlayerTurnSpeed * deltaSeconds) + input.mouseTurn;
  player.angle = std::remainder(player.angle, 2.0F * kPi);
  const Vec2 facing{std::cos(player.angle), std::sin(player.angle)};
  Vec2 move{(facing.x * input.forward) - (facing.y * input.strafe),
            (facing.y * input.forward) + (facing.x * input.strafe)};
  const float length = std::hypot(move.x, move.y);
  if (length > 1.0F) {
    move = {move.x / length, move.y / length};
  }
  if (input.dash && player.dashCooldown <= 0.0F) {
    player.dashDirection = length > 0.0F ? move : facing;
    player.dashTimer = kDashSeconds;
    player.dashCooldown = kDashCooldown;
    play(SoundCue::Dash);
  }
  if (player.dashTimer > 0.0F) {
    dashPlayer(deltaSeconds);
    return;
  }
  if (length > 0.0F) {
    const float step = kPlayerSpeed *
                       (encoreTimer > 0.0F ? kEncoreSpeed : 1.0F) *
                       deltaSeconds;
    moveBody(player.position, {move.x * step, move.y * step});
    player.walkPhase += step * 2.2F;
  }
}

void Game::updatePlayer(const Input& input, float deltaSeconds) {
  countDown(player.cooldown, deltaSeconds);
  countDown(player.confettiCooldown, deltaSeconds);
  countDown(player.mercyTimer, deltaSeconds);
  countDown(player.attackTimer, deltaSeconds);
  countDown(player.dashCooldown, deltaSeconds);
  movePlayer(input, deltaSeconds);
  if (input.encore && encoreTimer <= 0.0F && encoreMeter >= kEncoreFull) {
    encoreTimer = kEncoreSeconds;
    encoreMeter = 0;
    burst(player.position, 80, 5.0F, kAnyColor);
    showMessage("ENCORE!");
    addShake(0.5F);
    play(SoundCue::Encore);
  }
  if (input.confetti) {
    fireConfetti();
  }
  if (input.fire) {
    firePrimary();
  }
  countDown(player.dashTimer, deltaSeconds);
}

void Game::updateIdle(const Input& input, float deltaSeconds) {
  const bool active = input.forward != 0.0F || input.strafe != 0.0F ||
                      input.turn != 0.0F || input.mouseTurn != 0.0F ||
                      input.fire || input.confetti || input.dash;
  idleTimer = active ? 0.0F : idleTimer + deltaSeconds;
  if (idleTimer >= kIdleSeconds) {
    idleTimer = 0.0F;
    say("Your status is now: Away");
  }
}

void Game::applyCheat(Cheat cheat) {
  if (cheat == Cheat::Retro) {
    retro = !retro;
    showMessage(retro ? "1989 mode" : "Back to the present");
  } else {
    party = !party;
    showMessage(party ? "PARTY MODE" : "Party's over");
  }
  play(SoundCue::Secret);
}

void Game::updateTimers(float deltaSeconds) {
  time += deltaSeconds;
  minutes += deltaSeconds * kGameMinutesPerSecond;
  countDown(messageTimer, deltaSeconds);
  countDown(encoreTimer, deltaSeconds);
  if (encoreTimer <= 0.0F) {
    countDown(comboTimer, deltaSeconds);
  }
  if (comboTimer <= 0.0F) {
    combo = 0;
  }
}

void Game::updateFeedback(float deltaSeconds) {
  countDown(damageFlash, deltaSeconds);
  countDown(pickupFlash, deltaSeconds);
  countDown(hitMarker, deltaSeconds);
  countDown(shake, deltaSeconds * 1.5F);
  for (Particle& particle : particles) {
    particle.life -= deltaSeconds;
    particle.rise -= 5.0F * deltaSeconds;
    particle.position.x += particle.velocity.x * deltaSeconds;
    particle.position.y += particle.velocity.y * deltaSeconds;
    particle.height =
        std::max(0.0F, particle.height + (particle.rise * deltaSeconds));
  }
  for (Popup& popup : popups) {
    popup.life -= deltaSeconds;
  }
  std::erase_if(particles,
                [](const Particle& item) { return item.life <= 0.0F; });
  std::erase_if(popups, [](const Popup& item) { return item.life <= 0.0F; });
}

void Game::update(float deltaSeconds, const Input& input) {
  if (input.cheat != Cheat::None) {
    applyCheat(input.cheat);
  }
  if (state == ScreenState::Title || state == ScreenState::Win) {
    if (input.enter) {
      start();
    }
    return;
  }
  if (state == ScreenState::Lose) {
    if (input.enter) {
      retryLevel();
    }
    return;
  }
  if (state == ScreenState::Paused) {
    if (input.enter || input.escape) {
      state = ScreenState::Playing;
    }
    return;
  }
  if (input.escape) {
    state = ScreenState::Paused;
    return;
  }
  if (leavesFloor()) {
    return;
  }
  updateTimers(deltaSeconds);
  updateFeedback(deltaSeconds);
  updateIdle(input, deltaSeconds);
  updateElevator(deltaSeconds);
  updateDoors(deltaSeconds);
  updatePlayer(input, deltaSeconds);
  collectPickups();
  updateEnemies(deltaSeconds);
  updateMemos(deltaSeconds);
  if (player.health <= 0) {
    lose("You got pulled into a meeting.");
    return;
  }
  if (minutes >= kConcertStartMinutes) {
    lose("The show started without you.");
  }
}

}
