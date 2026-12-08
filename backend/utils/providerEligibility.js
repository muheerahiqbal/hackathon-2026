const normalize = function (value) {
  return typeof value === "string"
    ? value
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
    : [];
};

const containsSequence = function (haystack, needle) {
  if (!needle.length || needle.length > haystack.length) {
    return false;
  }

  return haystack.some(function (_, index) {
    return needle.every(function (word, offset) {
      return haystack[index + offset] === word;
    });
  });
};

export const providerOffersService = function (categories, service) {
  if (!Array.isArray(categories) || !service) {
    return false;
  }

  const serviceLabels = [service.category, service.name]
    .map(normalize)
    .filter(function (label) {
      return label.length > 0;
    });

  return categories.some(function (category) {
    const normalizedCategory = normalize(category);
    return serviceLabels.some(function (label) {
      return (
        normalizedCategory.length === label.length &&
        normalizedCategory.every(function (word, index) {
          return word === label[index];
        })
      );
    });
  });
};

export const providerSupportsArea = function (serviceAreas, serviceArea) {
  if (!Array.isArray(serviceAreas)) {
    return false;
  }

  const requestedArea = normalize(serviceArea);

  if (!requestedArea.length) {
    return false;
  }

  return serviceAreas.some(function (area) {
    const normalizedArea = normalize(area);

    return (
      normalizedArea.length === requestedArea.length &&
      normalizedArea.every(function (word, index) {
        return word === requestedArea[index];
      })
    );
  });
};

export const providerServesAddress = function (serviceAreas, serviceAddress) {
  if (!Array.isArray(serviceAreas)) {
    return false;
  }

  const addressWords = normalize(serviceAddress);

  if (!addressWords.length) {
    return false;
  }

  return serviceAreas.some(function (area) {
    const areaWords = normalize(area);

    return (
      containsSequence(addressWords, areaWords) ||
      containsSequence(areaWords, addressWords)
    );
  });
};
