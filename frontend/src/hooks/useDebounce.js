import { useEffect, useState } from 'react';

/**
 * Delays updating a rapidly changing value until `delay` ms have elapsed
 * without further changes. Ideal for search and filter inputs.
 *
 * @template T
 * @param {T} value - Input value to debounce.
 * @param {number} [delay=250] - Debounce delay in milliseconds.
 * @returns {T} Debounced value.
 */
export default function useDebounce(value, delay = 250) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}
