#include "escape_office/synth.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <vector>

#include "escape_office/constants.hpp"
#include "escape_office/game.hpp"

namespace escape_office {
namespace {

constexpr float kStepSeconds = 60.0F / 132.0F / 4.0F;
constexpr std::array<int, 8> kBass{45, 45, 41, 41, 48, 48, 43, 43};
constexpr std::array<std::array<int, 3>, 4> kChords{
    {{57, 60, 64}, {57, 60, 65}, {55, 60, 64}, {55, 59, 62}}};
constexpr std::array<int, 64> kMelody{
    76, 0, 0,  74, 0,  72, 0,  74, 76, 0, 79, 0, 76, 0, 0,  0,
    77, 0, 0,  76, 0,  74, 0,  72, 69, 0, 72, 0, 74, 0, 0,  0,
    72, 0, 0,  74, 0,  76, 0,  79, 81, 0, 79, 0, 76, 0, 0,  0,
    74, 0, 74, 0,  76, 0,  74, 0,  71, 0, 67, 0, 71, 0, 74, 0};

std::vector<Tone> tonesFor(SoundCue cue) {
  switch (cue) {
    case SoundCue::Stapler:
      return {{Wave::Square, 900.0F, 200.0F, 0.08F, 0.12F, 0.0F},
              {Wave::Noise, 1.0F, 1.0F, 0.04F, 0.1F, 0.0F}};
    case SoundCue::Keyboard:
      return {{Wave::Triangle, 300.0F, 120.0F, 0.1F, 0.2F, 0.0F}};
    case SoundCue::Confetti:
      return {{Wave::Saw, 220.0F, 40.0F, 0.3F, 0.2F, 0.0F},
              {Wave::Noise, 1.0F, 1.0F, 0.25F, 0.25F, 0.0F}};
    case SoundCue::Dash:
      return {{Wave::Saw, 140.0F, 620.0F, 0.18F, 0.09F, 0.0F},
              {Wave::Noise, 1.0F, 1.0F, 0.15F, 0.1F, 0.0F}};
    case SoundCue::Encore:
      return {{Wave::Square, 440.0F, 880.0F, 0.25F, 0.1F, 0.0F},
              {Wave::Square, 554.0F, 1108.0F, 0.35F, 0.1F, 0.07F},
              {Wave::Square, 659.0F, 1318.0F, 0.6F, 0.1F, 0.14F}};
    case SoundCue::Explosion:
      return {{Wave::Saw, 130.0F, 25.0F, 0.6F, 0.28F, 0.0F},
              {Wave::Noise, 1.0F, 1.0F, 0.7F, 0.3F, 0.0F}};
    case SoundCue::Alarm:
      return {{Wave::Square, 740.0F, 740.0F, 0.12F, 0.07F, 0.0F},
              {Wave::Square, 587.0F, 587.0F, 0.12F, 0.07F, 0.12F},
              {Wave::Square, 740.0F, 740.0F, 0.12F, 0.07F, 0.24F},
              {Wave::Square, 587.0F, 587.0F, 0.2F, 0.07F, 0.36F}};
    case SoundCue::Combo:
      return {{Wave::Triangle, 880.0F, 1320.0F, 0.12F, 0.14F, 0.0F},
              {Wave::Triangle, 1320.0F, 1760.0F, 0.18F, 0.14F, 0.07F}};
    case SoundCue::Secret:
      return {{Wave::Triangle, 784.0F, 784.0F, 0.12F, 0.14F, 0.0F},
              {Wave::Triangle, 988.0F, 988.0F, 0.12F, 0.14F, 0.07F},
              {Wave::Triangle, 1175.0F, 1175.0F, 0.12F, 0.14F, 0.14F},
              {Wave::Triangle, 1568.0F, 1568.0F, 0.4F, 0.14F, 0.21F}};
    case SoundCue::Meow:
      return {{Wave::Saw, 500.0F, 900.0F, 0.16F, 0.07F, 0.0F},
              {Wave::Saw, 900.0F, 420.0F, 0.4F, 0.07F, 0.14F}};
    case SoundCue::Hit:
      return {{Wave::Saw, 400.0F, 250.0F, 0.08F, 0.1F, 0.0F}};
    case SoundCue::EnemyDown:
      return {{Wave::Saw, 500.0F, 80.0F, 0.35F, 0.12F, 0.0F},
              {Wave::Square, 250.0F, 60.0F, 0.35F, 0.06F, 0.07F}};
    case SoundCue::Hurt:
      return {{Wave::Saw, 180.0F, 90.0F, 0.2F, 0.16F, 0.0F}};
    case SoundCue::Pickup:
      return {{Wave::Square, 660.0F, 660.0F, 0.07F, 0.08F, 0.0F},
              {Wave::Square, 990.0F, 990.0F, 0.12F, 0.08F, 0.07F}};
    case SoundCue::Door:
      return {{Wave::Triangle, 120.0F, 220.0F, 0.25F, 0.12F, 0.0F}};
    case SoundCue::Denied:
      return {{Wave::Square, 160.0F, 150.0F, 0.25F, 0.1F, 0.0F}};
    case SoundCue::Memo:
      return {{Wave::Triangle, 1200.0F, 500.0F, 0.15F, 0.06F, 0.0F}};
    case SoundCue::Level:
      return {{Wave::Square, 523.0F, 523.0F, 0.15F, 0.08F, 0.0F},
              {Wave::Square, 784.0F, 784.0F, 0.3F, 0.08F, 0.07F}};
    case SoundCue::Win:
      return {{Wave::Square, 523.0F, 1046.0F, 0.9F, 0.09F, 0.0F},
              {Wave::Triangle, 659.0F, 1318.0F, 0.9F, 0.09F, 0.07F}};
    case SoundCue::Lose:
      return {{Wave::Saw, 300.0F, 60.0F, 1.0F, 0.12F, 0.0F}};
  }
  return {};
}

}

void Synth::play(SoundCue cue) {
  for (const Tone& tone : tonesFor(cue)) {
    voices_.push_back({tone, -tone.delay, 0.0F});
  }
}

void Synth::playNote(Wave wave, int note, float seconds, float volume) {
  const float pitch = 440.0F * std::exp2(static_cast<float>(note - 69) / 12.0F);
  voices_.push_back({{wave, pitch, pitch, seconds, volume, 0.0F}, 0.0F, 0.0F});
}

void Synth::playStep(int intensity) {
  const std::size_t beat = step_ % 16U;
  const std::size_t bar = (step_ / 16U) % 4U;
  if (beat % 4U == 0U) {
    voices_.push_back(
        {{Wave::Sine, 150.0F, 42.0F, 0.16F, 0.26F, 0.0F}, 0.0F, 0.0F});
  }
  if (beat % 2U == 0U) {
    const int root = kBass[(bar * 2U) + (beat / 8U)];
    playNote(Wave::Saw, beat % 4U == 2U ? root + 12 : root, 0.13F, 0.055F);
  }
  if (beat == 4U || beat == 12U) {
    playNote(Wave::Noise, 69, 0.12F, 0.07F);
  }
  if (intensity >= 2) {
    playNote(Wave::Square, kChords[bar][step_ % 3U] + 12, 0.09F, 0.02F);
    playNote(Wave::Noise, 69, 0.03F, beat % 4U == 2U ? 0.05F : 0.02F);
  }
  const int melody = kMelody[step_ % kMelody.size()];
  if (intensity >= 3 && melody > 0) {
    playNote(Wave::Square, melody, 0.2F, 0.045F);
  }
  ++step_;
}

float Synth::sampleVoice(Voice& voice) {
  constexpr float step = 1.0F / static_cast<float>(kSampleRate);
  voice.age += step;
  if (voice.age < 0.0F) {
    return 0.0F;
  }
  const Tone& tone = voice.tone;
  const float progress = std::min(1.0F, voice.age / tone.seconds);
  const float pitch = tone.from + ((tone.to - tone.from) * progress);
  voice.phase += pitch * step;
  voice.phase -= std::floor(voice.phase);
  const float loudness = tone.volume * (1.0F - progress) * (1.0F - progress);
  switch (tone.wave) {
    case Wave::Sine:
      return std::sin(voice.phase * 2.0F * kPi) * loudness;
    case Wave::Square:
      return (voice.phase < 0.5F ? 1.0F : -1.0F) * loudness;
    case Wave::Saw:
      return ((voice.phase * 2.0F) - 1.0F) * loudness;
    case Wave::Triangle:
      return ((std::abs(voice.phase - 0.5F) * 4.0F) - 1.0F) * loudness;
    case Wave::Noise:
      break;
  }
  noise_ = (noise_ * 1664525U) + 1013904223U;
  return ((static_cast<float>(noise_ >> 16U) / 32768.0F) - 1.0F) * loudness;
}

void Synth::render(std::vector<float>& samples, std::size_t count,
                   int intensity) {
  constexpr auto stepSamples =
      static_cast<std::size_t>(kStepSeconds * static_cast<float>(kSampleRate));
  samples.assign(count, 0.0F);
  for (float& sample : samples) {
    if (untilStep_ == 0U) {
      untilStep_ = stepSamples;
      if (intensity > 0) {
        playStep(intensity);
      }
    }
    --untilStep_;
    for (Voice& voice : voices_) {
      sample += sampleVoice(voice);
    }
    sample = std::clamp(sample, -1.0F, 1.0F);
  }
  std::erase_if(voices_, [](const Voice& voice) {
    return voice.age >= voice.tone.seconds;
  });
}

}
