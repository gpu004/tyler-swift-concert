#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

#include "escape_office/constants.hpp"

namespace escape_office {

struct Vec2 {
  float x = 0.0F;
  float y = 0.0F;
};

enum class ScreenState : std::uint8_t { Title, Playing, Win, Lose, Paused };

enum class EnemyType : std::uint8_t { Intern, Manager, Hr, Ceo };

enum class PickupType : std::uint8_t {
  Coffee,
  Staples,
  Confetti,
  Keycard,
  Bracelet,
  Vinyl,
  Cat
};

enum class Weapon : std::uint8_t { Stapler, Keyboard, Confetti };

enum class Cheat : std::uint8_t { None, Retro, Party };

enum class SoundCue : std::uint8_t {
  Stapler,
  Keyboard,
  Confetti,
  Dash,
  Encore,
  Explosion,
  Alarm,
  Combo,
  Secret,
  Meow,
  Hit,
  EnemyDown,
  Hurt,
  Pickup,
  Door,
  Denied,
  Memo,
  Level,
  Win,
  Lose
};

struct Player {
  Vec2 position;
  float angle = 0.0F;
  int health = kMaxHealth;
  int staples = kStartingStaples;
  int confetti = kStartingConfetti;
  bool hasKeycard = false;
  float cooldown = 0.0F;
  float confettiCooldown = 0.0F;
  float attackTimer = 0.0F;
  Weapon weapon = Weapon::Stapler;
  float walkPhase = 0.0F;
  float mercyTimer = 0.0F;
  float dashTimer = 0.0F;
  float dashCooldown = 0.0F;
  Vec2 dashDirection;
};

struct EnemyStats {
  int health = 0;
  float speed = 0.0F;
  int meleeDamage = 0;
  float meleeCooldown = 0.0F;
  int meleeMinutes = 0;
  int memoDamage = 0;
  float memoCooldown = 0.0F;
  int memoFan = 0;
  bool keepsDistance = false;
  float hitRadius = 0.4F;
  float knockback = 1.0F;
  int koMinutes = 0;
  int points = 0;
  PickupType drop = PickupType::Staples;
};

struct Enemy {
  EnemyType type = EnemyType::Intern;
  Vec2 position;
  Vec2 knock;
  int health = 0;
  bool awake = false;
  bool alive = true;
  float windup = 0.0F;
  float meleeCooldown = 0.0F;
  float memoCooldown = 0.0F;
  float hurtTimer = 0.0F;
  float attackTimer = 0.0F;
  float walkPhase = 0.0F;
};

struct Pickup {
  PickupType type = PickupType::Coffee;
  Vec2 position;
  bool active = true;
};

struct Printer {
  Vec2 position;
  bool exploded = false;
};

struct Memo {
  Vec2 position;
  Vec2 velocity;
  int damage = 0;
  bool returned = false;
  bool active = true;
};

struct Particle {
  Vec2 position;
  float height = 0.0F;
  Vec2 velocity;
  float rise = 0.0F;
  float life = 0.0F;
  int color = 0;
};

struct Popup {
  std::string text;
  float life = 1.0F;
};

struct Input {
  float forward = 0.0F;
  float strafe = 0.0F;
  float turn = 0.0F;
  float mouseTurn = 0.0F;
  bool fire = false;
  bool confetti = false;
  bool dash = false;
  bool encore = false;
  bool enter = false;
  bool escape = false;
  Cheat cheat = Cheat::None;
};

struct Checkpoint {
  int staples = kStartingStaples;
  int confetti = kStartingConfetti;
  float minutes = kClockStartMinutes;
  int score = 0;
  int kills = 0;
  int vinyls = 0;
};

struct Objective {
  std::string text;
  Vec2 target;
};

template <typename Value>
using Grid = std::array<std::array<Value, static_cast<std::size_t>(kMapSize)>,
                        static_cast<std::size_t>(kMapSize)>;

struct LevelDefinition {
  std::string_view name;
  std::string_view exitName;
  bool dark = false;
  std::array<std::string_view, static_cast<std::size_t>(kMapSize)> rows;
};

class Game {
 public:
  Game();

  void update(float deltaSeconds, const Input& input);
  void start();
  void loadLevel(std::size_t levelIndex);
  void setScreenshotState(ScreenState screen, std::size_t levelIndex);
  void damageEnemy(Enemy& enemy, int damage, Vec2 source, float knockback);
  bool damagePlayer(int amount);
  [[nodiscard]] std::vector<SoundCue> takeSounds();

  [[nodiscard]] char tileAt(int x, int y) const;
  [[nodiscard]] bool isSolid(Vec2 point) const;
  [[nodiscard]] bool canOccupy(Vec2 point) const;
  [[nodiscard]] bool hasLineOfSight(Vec2 from, Vec2 to) const;
  [[nodiscard]] bool hasClearPath(Vec2 from, Vec2 to) const;
  [[nodiscard]] float castRay(Vec2 origin, float angle,
                              float maxDistance) const;
  [[nodiscard]] Grid<int> flowField(Vec2 target, bool throughDoors) const;
  [[nodiscard]] Objective objective() const;
  [[nodiscard]] float minutesLeft() const;
  [[nodiscard]] std::string clockText() const;
  [[nodiscard]] std::string seatsText() const;
  [[nodiscard]] float encoreFraction() const;
  [[nodiscard]] const LevelDefinition& level() const;
  [[nodiscard]] int musicIntensity() const;

  ScreenState state = ScreenState::Title;
  Player player;
  Grid<char> map{};
  Grid<float> doorProgress{};
  std::vector<Enemy> enemies;
  std::vector<Pickup> pickups;
  std::vector<Printer> printers;
  std::vector<Memo> memos;
  std::vector<Particle> particles;
  std::vector<Popup> popups;
  std::vector<Vec2> replyAllPoints;
  Vec2 exit;
  Checkpoint checkpoint;
  std::size_t currentLevel = 0;
  int retries = 0;
  float time = 0.0F;
  float minutes = kClockStartMinutes;
  int kills = 0;
  int score = 0;
  int bestScore = 0;
  int combo = 0;
  float comboTimer = 0.0F;
  int bestCombo = 0;
  int encoreMeter = 0;
  float encoreTimer = 0.0F;
  int vinyls = 0;
  bool retro = false;
  bool party = false;
  bool printerJoked = false;
  float idleTimer = 0.0F;
  bool elevatorCalled = false;
  float elevatorTimer = 0.0F;
  bool allHands = false;
  float summonTimer = 0.0F;
  std::size_t summonCount = 0;
  std::string message;
  float messageTimer = 0.0F;
  std::string lossReason;
  float damageFlash = 0.0F;
  float pickupFlash = 0.0F;
  float hitMarker = 0.0F;
  float shake = 0.0F;

 private:
  void retryLevel();
  void lose(std::string_view reason);
  void applyCheat(Cheat cheat);
  void updateIdle(const Input& input, float deltaSeconds);
  void updateTimers(float deltaSeconds);
  void updateFeedback(float deltaSeconds);
  void updateDoors(float deltaSeconds);
  void updateElevator(float deltaSeconds);
  void updatePlayer(const Input& input, float deltaSeconds);
  void movePlayer(const Input& input, float deltaSeconds);
  void dashPlayer(float deltaSeconds);
  void collectPickups();
  [[nodiscard]] bool applyPickup(PickupType type);
  [[nodiscard]] bool leavesFloor();
  [[nodiscard]] bool takeExit();
  void completeLevel();

  void firePrimary();
  void fireConfetti();
  void swingKeyboard();
  void shoot(float angle, float range, int damage, float knockback);
  void explodePrinter(std::size_t index);
  void knockOut(Enemy& enemy);
  void rewindClock(float amount);
  void awardBonus(int points, std::string_view text);
  void revealSecret(Vec2 point);
  void revealSecretsNear(Vec2 point, float reach);
  [[nodiscard]] float cooldownScale() const;
  [[nodiscard]] bool isInvulnerable() const;

  void updateEnemies(float deltaSeconds);
  void updateEnemy(Enemy& enemy, const Grid<int>& field, float deltaSeconds);
  void attack(Enemy& enemy, float distance, bool sees, float deltaSeconds);
  void strike(Enemy& enemy, float distance, bool sees);
  void throwMemos(Enemy& enemy);
  void updateCeo(float deltaSeconds);
  void separateEnemies();
  void updateMemos(float deltaSeconds);
  void returnToSender(Memo& memo) const;
  void replyAll();
  void spawnIntern(Vec2 point);
  [[nodiscard]] Vec2 chaseDirection(const Enemy& enemy, float distance,
                                    bool sees, const Grid<int>& field) const;

  void moveBody(Vec2& body, Vec2 offset) const;
  void showMessage(std::string_view text);
  void say(std::string_view text);
  void showPopup(std::string text);
  void addShake(float amount);
  void burst(Vec2 point, int count, float speed, int color);
  [[nodiscard]] float random();
  void play(SoundCue cue);

  std::uint32_t seed_ = 1989U;
  std::vector<SoundCue> sounds_;
};

[[nodiscard]] const std::array<LevelDefinition, kLevelCount>&
levelDefinitions();
[[nodiscard]] const EnemyStats& statsFor(EnemyType type);
[[nodiscard]] Enemy makeEnemy(EnemyType type, Vec2 position, bool awake);
[[nodiscard]] Vec2 flowDirection(const Grid<int>& field, Vec2 from);
[[nodiscard]] float distanceBetween(Vec2 first, Vec2 second);

}
