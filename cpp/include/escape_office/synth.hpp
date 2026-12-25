#pragma once

#include <cstddef>
#include <cstdint>
#include <vector>

#include "escape_office/game.hpp"

namespace escape_office {

inline constexpr int kSampleRate = 44100;

enum class Wave : std::uint8_t { Sine, Square, Saw, Triangle, Noise };

struct Tone {
  Wave wave = Wave::Sine;
  float from = 0.0F;
  float to = 0.0F;
  float seconds = 0.0F;
  float volume = 0.0F;
  float delay = 0.0F;
};

class Synth {
 public:
  void play(SoundCue cue);
  void render(std::vector<float>& samples, std::size_t count, int intensity);

 private:
  struct Voice {
    Tone tone;
    float age = 0.0F;
    float phase = 0.0F;
  };

  void playStep(int intensity);
  void playNote(Wave wave, int note, float seconds, float volume);
  [[nodiscard]] float sampleVoice(Voice& voice);

  std::vector<Voice> voices_;
  std::size_t step_ = 0U;
  std::size_t untilStep_ = 0U;
  std::uint32_t noise_ = 1U;
};

}
