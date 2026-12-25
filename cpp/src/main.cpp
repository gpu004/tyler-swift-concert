#include <SDL.h>
#include <SDL_audio.h>
#include <SDL_error.h>
#include <SDL_events.h>
#include <SDL_hints.h>
#include <SDL_keyboard.h>
#include <SDL_keycode.h>
#include <SDL_mouse.h>
#include <SDL_pixels.h>
#include <SDL_render.h>
#include <SDL_scancode.h>
#include <SDL_stdinc.h>
#include <SDL_video.h>

#include <algorithm>
#include <array>
#include <chrono>
#include <cstddef>
#include <cstdint>
#include <exception>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>
#include <string_view>
#include <vector>

#include "escape_office/constants.hpp"
#include "escape_office/game.hpp"
#include "escape_office/renderer.hpp"
#include "escape_office/synth.hpp"

namespace {

using escape_office::Cheat;
using escape_office::Game;
using escape_office::Input;
using escape_office::Renderer;
using escape_office::ScreenState;
using escape_office::Synth;

struct ScreenshotOptions {
  std::string path;
  std::string state = "title";
  std::size_t level = 1U;
  float seconds = 0.5F;
};

void writeLittleEndian32(std::ofstream& file, std::uint32_t value) {
  const std::array<char, 4> bytes{{
      static_cast<char>(value & 0xFFU),
      static_cast<char>((value >> 8U) & 0xFFU),
      static_cast<char>((value >> 16U) & 0xFFU),
      static_cast<char>((value >> 24U) & 0xFFU),
  }};
  file.write(bytes.data(), static_cast<std::streamsize>(bytes.size()));
}

void saveBitmap(const std::string& path,
                const std::vector<std::uint32_t>& pixels) {
  const std::filesystem::path outputPath(path);
  if (!outputPath.parent_path().empty()) {
    std::filesystem::create_directories(outputPath.parent_path());
  }
  std::ofstream file(outputPath, std::ios::binary);
  if (!file) {
    throw std::runtime_error("Could not open screenshot output");
  }
  constexpr auto pixelBytes = static_cast<std::uint32_t>(
      escape_office::kFramebufferWidth * escape_office::kFramebufferHeight * 3);
  constexpr std::uint32_t headerBytes = 54U;
  file.put('B');
  file.put('M');
  writeLittleEndian32(file, headerBytes + pixelBytes);
  writeLittleEndian32(file, 0U);
  writeLittleEndian32(file, headerBytes);
  writeLittleEndian32(file, 40U);
  writeLittleEndian32(
      file, static_cast<std::uint32_t>(escape_office::kFramebufferWidth));
  writeLittleEndian32(
      file, static_cast<std::uint32_t>(escape_office::kFramebufferHeight));
  file.put(1);
  file.put(0);
  file.put(24);
  file.put(0);
  writeLittleEndian32(file, 0U);
  writeLittleEndian32(file, pixelBytes);
  writeLittleEndian32(file, 2835U);
  writeLittleEndian32(file, 2835U);
  writeLittleEndian32(file, 0U);
  writeLittleEndian32(file, 0U);
  for (int y = escape_office::kFramebufferHeight - 1; y >= 0; --y) {
    for (int x = 0; x < escape_office::kFramebufferWidth; ++x) {
      const auto index =
          static_cast<std::size_t>(y) *
              static_cast<std::size_t>(escape_office::kFramebufferWidth) +
          static_cast<std::size_t>(x);
      const std::uint32_t pixel = pixels[index];
      file.put(static_cast<char>(pixel & 0xFFU));
      file.put(static_cast<char>((pixel >> 8U) & 0xFFU));
      file.put(static_cast<char>((pixel >> 16U) & 0xFFU));
    }
  }
  if (!file) {
    throw std::runtime_error("Could not write screenshot output");
  }
}

ScreenState parseState(const std::string& state) {
  if (state == "title") {
    return ScreenState::Title;
  }
  if (state == "play") {
    return ScreenState::Playing;
  }
  if (state == "win") {
    return ScreenState::Win;
  }
  if (state == "lose") {
    return ScreenState::Lose;
  }
  throw std::invalid_argument("State must be title, play, win, or lose");
}

ScreenshotOptions parseArguments(int argc, char** argv) {
  ScreenshotOptions options;
  for (int index = 1; index < argc; ++index) {
    const std::string_view argument(argv[index]);
    if (argument == "--screenshot" && index + 1 < argc) {
      options.path = argv[++index];
    } else if (argument == "--state" && index + 1 < argc) {
      options.state = argv[++index];
    } else if (argument == "--level" && index + 1 < argc) {
      options.level = static_cast<std::size_t>(std::stoul(argv[++index]));
    } else if (argument == "--seconds" && index + 1 < argc) {
      options.seconds = std::stof(argv[++index]);
    } else {
      throw std::invalid_argument("Invalid screenshot arguments");
    }
  }
  if (options.level < 1U || options.level > escape_office::kLevelCount ||
      options.seconds < 0.0F || options.path.empty()) {
    throw std::invalid_argument("Screenshot requires a path and valid options");
  }
  return options;
}

int runScreenshot(int argc, char** argv) {
  const ScreenshotOptions options = parseArguments(argc, argv);
  Game game;
  game.setScreenshotState(parseState(options.state), options.level - 1U);
  constexpr float fixedDelta = 1.0F / 60.0F;
  float simulated = 0.0F;
  const Input noInput;
  while (simulated < options.seconds) {
    const float delta = std::min(fixedDelta, options.seconds - simulated);
    game.update(delta, noInput);
    simulated += delta;
  }
  Renderer renderer;
  renderer.render(game, options.seconds);
  saveBitmap(options.path, renderer.pixels());
  return 0;
}

struct Presses {
  bool fire = false;
  bool dash = false;
  bool encore = false;
  bool enter = false;
  bool escape = false;
  float mouseDeltaX = 0.0F;
  Cheat cheat = Cheat::None;
};

class CheatDetector {
 public:
  Cheat press(SDL_Keycode key) {
    std::ranges::rotate(recent_, recent_.begin() + 1);
    recent_.back() = key;
    constexpr std::array<SDL_Keycode, 4> retro{SDLK_1, SDLK_9, SDLK_8, SDLK_9};
    constexpr std::array<SDL_Keycode, 10> party{
        SDLK_UP,    SDLK_UP,   SDLK_DOWN,  SDLK_DOWN, SDLK_LEFT,
        SDLK_RIGHT, SDLK_LEFT, SDLK_RIGHT, SDLK_b,    SDLK_a};
    if (std::equal(retro.rbegin(), retro.rend(), recent_.rbegin())) {
      return Cheat::Retro;
    }
    return recent_ == party ? Cheat::Party : Cheat::None;
  }

 private:
  std::array<SDL_Keycode, 10> recent_{};
};

void handleKey(SDL_Keycode key, Presses& presses, CheatDetector& cheats) {
  const Cheat cheat = cheats.press(key);
  if (cheat != Cheat::None) {
    presses.cheat = cheat;
  }
  switch (key) {
    case SDLK_LSHIFT:
    case SDLK_RSHIFT:
      presses.dash = true;
      break;
    case SDLK_e:
    case SDLK_q:
      presses.encore = true;
      break;
    case SDLK_RETURN:
    case SDLK_KP_ENTER:
      presses.enter = true;
      break;
    case SDLK_ESCAPE:
    case SDLK_p:
      presses.escape = true;
      break;
    case SDLK_SPACE:
      presses.fire = true;
      break;
    default:
      break;
  }
}

bool pollEvents(Presses& presses, CheatDetector& cheats) {
  SDL_Event event{};
  while (SDL_PollEvent(&event) != 0) {
    if (event.type == SDL_QUIT) {
      return false;
    }
    if (event.type == SDL_KEYDOWN && event.key.repeat == 0U) {
      handleKey(event.key.keysym.sym, presses, cheats);
    } else if (event.type == SDL_MOUSEMOTION) {
      presses.mouseDeltaX += static_cast<float>(event.motion.xrel);
    } else if (event.type == SDL_MOUSEBUTTONDOWN &&
               event.button.button == SDL_BUTTON_LEFT) {
      presses.fire = true;
    }
  }
  return true;
}

Input readInput(const Presses& presses) {
  const Uint8* keyboard = SDL_GetKeyboardState(nullptr);
  const auto held = [keyboard](SDL_Scancode key) {
    return keyboard[static_cast<int>(key)] != 0U;
  };
  const auto axis = [](bool positive, bool negative) {
    return (positive ? 1.0F : 0.0F) - (negative ? 1.0F : 0.0F);
  };
  const Uint32 buttons = SDL_GetMouseState(nullptr, nullptr);
  Input input;
  input.forward = axis(held(SDL_SCANCODE_W) || held(SDL_SCANCODE_UP),
                       held(SDL_SCANCODE_S) || held(SDL_SCANCODE_DOWN));
  input.strafe = axis(held(SDL_SCANCODE_D), held(SDL_SCANCODE_A));
  input.turn = axis(held(SDL_SCANCODE_RIGHT), held(SDL_SCANCODE_LEFT));
  input.mouseTurn = presses.mouseDeltaX * escape_office::kMouseSensitivity;
  input.fire = presses.fire || held(SDL_SCANCODE_SPACE) ||
               (buttons & SDL_BUTTON(SDL_BUTTON_LEFT)) != 0U;
  input.confetti =
      held(SDL_SCANCODE_F) || (buttons & SDL_BUTTON(SDL_BUTTON_RIGHT)) != 0U;
  input.dash = presses.dash;
  input.encore = presses.encore;
  input.enter = presses.enter;
  input.escape = presses.escape;
  input.cheat = presses.cheat;
  return input;
}

SDL_AudioDeviceID openAudio() {
  SDL_AudioSpec wanted{};
  wanted.freq = escape_office::kSampleRate;
  wanted.format = AUDIO_F32SYS;
  wanted.channels = 1;
  wanted.samples = 512;
  const SDL_AudioDeviceID device =
      SDL_OpenAudioDevice(nullptr, 0, &wanted, nullptr, 0);
  if (device == 0U) {
    std::cerr << "Playing without sound: " << SDL_GetError() << '\n';
    return 0U;
  }
  SDL_PauseAudioDevice(device, 0);
  return device;
}

void queueAudio(SDL_AudioDeviceID device, Synth& synth,
                std::vector<float>& samples, int intensity) {
  constexpr std::size_t targetSamples = 2048U;
  if (device == 0U) {
    return;
  }
  const std::size_t queued = SDL_GetQueuedAudioSize(device) / sizeof(float);
  if (queued < targetSamples) {
    synth.render(samples, targetSamples - queued, intensity);
    SDL_QueueAudio(device, samples.data(),
                   static_cast<Uint32>(samples.size() * sizeof(float)));
  }
}

int runWindow() {
  if (SDL_Init(SDL_INIT_VIDEO | SDL_INIT_AUDIO) != 0) {
    std::cerr << "SDL initialization failed: " << SDL_GetError() << '\n';
    return 1;
  }
  SDL_SetHint(SDL_HINT_RENDER_SCALE_QUALITY, "0");
  SDL_Window* window =
      SDL_CreateWindow("Escape the Office", SDL_WINDOWPOS_CENTERED,
                       SDL_WINDOWPOS_CENTERED, 960, 600, SDL_WINDOW_RESIZABLE);
  if (window == nullptr) {
    std::cerr << "SDL window creation failed: " << SDL_GetError() << '\n';
    SDL_Quit();
    return 1;
  }
  SDL_Renderer* sdlRenderer = SDL_CreateRenderer(
      window, -1, SDL_RENDERER_ACCELERATED | SDL_RENDERER_PRESENTVSYNC);
  if (sdlRenderer == nullptr) {
    sdlRenderer = SDL_CreateRenderer(window, -1, SDL_RENDERER_SOFTWARE);
  }
  if (sdlRenderer == nullptr) {
    std::cerr << "SDL renderer creation failed: " << SDL_GetError() << '\n';
    SDL_DestroyWindow(window);
    SDL_Quit();
    return 1;
  }
  SDL_RenderSetLogicalSize(sdlRenderer, escape_office::kFramebufferWidth,
                           escape_office::kFramebufferHeight);
  SDL_Texture* texture = SDL_CreateTexture(
      sdlRenderer, SDL_PIXELFORMAT_ARGB8888, SDL_TEXTUREACCESS_STREAMING,
      escape_office::kFramebufferWidth, escape_office::kFramebufferHeight);
  if (texture == nullptr) {
    std::cerr << "SDL texture creation failed: " << SDL_GetError() << '\n';
    SDL_DestroyRenderer(sdlRenderer);
    SDL_DestroyWindow(window);
    SDL_Quit();
    return 1;
  }
  Game game;
  Renderer renderer;
  Synth synth;
  CheatDetector cheats;
  Presses presses;
  std::vector<float> samples;
  const SDL_AudioDeviceID audio = openAudio();
  float accumulator = 0.0F;
  float seconds = 0.0F;
  auto previous = std::chrono::steady_clock::now();
  while (pollEvents(presses, cheats)) {
    const auto current = std::chrono::steady_clock::now();
    const float frameDelta = std::min(
        0.25F, std::chrono::duration<float>(current - previous).count());
    previous = current;
    accumulator += frameDelta;
    seconds += frameDelta;
    while (accumulator >= escape_office::kFixedDelta) {
      game.update(escape_office::kFixedDelta, readInput(presses));
      presses = {};
      accumulator -= escape_office::kFixedDelta;
    }
    SDL_SetRelativeMouseMode(game.state == ScreenState::Playing ? SDL_TRUE
                                                                : SDL_FALSE);
    for (const escape_office::SoundCue cue : game.takeSounds()) {
      synth.play(cue);
    }
    queueAudio(audio, synth, samples, game.musicIntensity());
    renderer.render(game, seconds);
    const auto& pixels = renderer.pixels();
    SDL_UpdateTexture(texture, nullptr, pixels.data(),
                      escape_office::kFramebufferWidth *
                          static_cast<int>(sizeof(std::uint32_t)));
    SDL_RenderClear(sdlRenderer);
    SDL_RenderCopy(sdlRenderer, texture, nullptr, nullptr);
    SDL_RenderPresent(sdlRenderer);
  }
  if (audio != 0U) {
    SDL_CloseAudioDevice(audio);
  }
  SDL_DestroyTexture(texture);
  SDL_DestroyRenderer(sdlRenderer);
  SDL_DestroyWindow(window);
  SDL_Quit();
  return 0;
}

}

int main(int argc, char** argv) {
  try {
    if (argc > 1) {
      return runScreenshot(argc, argv);
    }
    return runWindow();
  } catch (const std::exception& error) {
    std::cerr << error.what() << '\n';
    return 2;
  }
}
