export const isObject = (
  object: unknown,
): object is Record<string, unknown> => {
  return (
    typeof object === "object" &&
    object !== null &&
    !Array.isArray(object) &&
    Object.keys(object).length > 0
  );
};

export const isArray = <T>(arr: unknown): arr is T[] => {
  return Array.isArray(arr) && arr.length > 0;
};
