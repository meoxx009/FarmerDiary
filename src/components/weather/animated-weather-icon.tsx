"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import type { WeatherDay } from "@/lib/types";

export interface AnimatedWeatherIconProps {
  condition: WeatherDay["condition"];
  size?: number;
}

export function AnimatedWeatherIcon({
  condition,
  size = 52,
}: AnimatedWeatherIconProps) {
  const prefersReduced = useReducedMotion();

  if (condition === "clear" || condition === "heat") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className="text-ink"
      >
        <motion.g
          animate={prefersReduced ? undefined : { rotate: 360 }}
          transition={
            prefersReduced
              ? undefined
              : { duration: 28, repeat: Infinity, ease: "linear" }
          }
          style={{ originX: "24px", originY: "24px" }}
        >
          <circle
            cx="24"
            cy="24"
            r="9"
            stroke="#08090B"
            strokeWidth="1.6"
            fill={condition === "heat" ? "#D9E8E7" : "#A8C9C8"}
          />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const x1 = 24 + Math.cos(rad) * 13;
            const y1 = 24 + Math.sin(rad) * 13;
            const x2 = 24 + Math.cos(rad) * 18;
            const y2 = 24 + Math.sin(rad) * 18;
            return (
              <line
                key={deg}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#08090B"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            );
          })}
        </motion.g>
      </svg>
    );
  }

  if (condition === "rain") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
      >
        <motion.path
          d="M14 28H35C38.3 28 41 25.3 41 22C41 19 38.7 16.5 35.8 16.1C34.8 11.5 30.8 8 26 8C21.1 8 17 11.6 16.2 16.3C12.7 16.7 10 19.6 10 23.2C10 25.9 11.8 28 14 28Z"
          fill="#D9E8E7"
          stroke="#08090B"
          strokeWidth="1.6"
          strokeLinejoin="round"
          animate={prefersReduced ? undefined : { y: [0, -1.5, 0] }}
          transition={
            prefersReduced
              ? undefined
              : { duration: 3.5, repeat: Infinity, ease: "easeInOut" }
          }
        />
        {[17, 24, 31].map((x, idx) => (
          <motion.line
            key={x}
            x1={x}
            y1="32"
            x2={x - 2}
            y2="39"
            stroke="#08090B"
            strokeWidth="1.6"
            strokeLinecap="round"
            animate={
              prefersReduced
                ? undefined
                : { y: [0, 3, 0], opacity: [0.4, 1, 0.4] }
            }
            transition={
              prefersReduced
                ? undefined
                : {
                    duration: 1.4,
                    delay: idx * 0.25,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }
            }
          />
        ))}
      </svg>
    );
  }

  if (condition === "wind") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
      >
        {[
          "M8 18H33C36 18 38 15.8 38 13.5C38 11.2 36 9.5 33.8 9.5C31.8 9.5 30.2 10.8 29.8 12.5",
          "M6 25H38C40.5 25 42 27 42 29C42 31.2 40.2 33 38 33C36 33 34.6 31.7 34.2 30",
          "M12 32H27",
        ].map((d, idx) => (
          <motion.path
            key={d}
            d={d}
            stroke="#08090B"
            strokeWidth="1.6"
            strokeLinecap="round"
            animate={prefersReduced ? undefined : { x: [0, 2.5, 0] }}
            transition={
              prefersReduced
                ? undefined
                : {
                    duration: 2.2,
                    delay: idx * 0.2,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }
            }
          />
        ))}
      </svg>
    );
  }

  // partly_cloudy
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="18"
        cy="17"
        r="6.5"
        fill="#A8C9C8"
        stroke="#08090B"
        strokeWidth="1.5"
      />
      <motion.path
        d="M15 34H35C38.3 34 41 31.3 41 28C41 25 38.7 22.5 35.8 22.1C34.8 17.8 31 14.5 26.5 14.5C21.8 14.5 17.8 17.9 17 22.4C13.7 22.8 11 25.5 11 29C11 31.8 12.8 34 15 34Z"
        fill="#FFFFFF"
        stroke="#08090B"
        strokeWidth="1.6"
        strokeLinejoin="round"
        animate={prefersReduced ? undefined : { x: [0, 2, 0] }}
        transition={
          prefersReduced
            ? undefined
            : { duration: 4, repeat: Infinity, ease: "easeInOut" }
        }
      />
    </svg>
  );
}
