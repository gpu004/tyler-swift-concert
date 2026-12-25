#pragma once

#include <array>
#include <cstddef>
#include <string_view>

namespace escape_office {

inline constexpr int kGlyphWidth = 5;
inline constexpr int kGlyphHeight = 7;
inline constexpr int kGlyphAdvance = 6;

using Glyph =
    std::array<std::string_view, static_cast<std::size_t>(kGlyphHeight)>;

[[nodiscard]] Glyph glyphFor(char character);

}
