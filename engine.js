
"use strict";

/*
 * LIVE MEDIA ACOUSTIC LAB
 * Acoustic Calculation Engine
 * Copyright (c) 2026 Live Media 48
 */

const AcousticEngine = (() => {

    function wavelength(frequency, speed = 343) {
        if (frequency <= 0 || speed <= 0) {
            throw new Error("Invalid frequency or sound speed");
        }
        return speed / frequency;
    }

    function phaseDelay(distance, frequency, speed = 343) {
        if (distance < 0 || frequency <= 0 || speed <= 0) {
            throw new Error("Invalid acoustic parameters");
        }

        return (distance / speed) * 1000;
    }

    function pressureAt(x, y, frequency, speed, subs) {
        if (!Array.isArray(subs) || frequency <= 0 || speed <= 0) {
            throw new Error("Invalid simulation input");
        }

        let real = 0;
        let imaginary = 0;

        const omega = 2 * Math.PI * frequency;

        for (const sub of subs) {
            const dx = x - sub.x;
            const dy = y - sub.y;

            const distance = Math.hypot(dx, dy);
            const safeDistance = Math.max(distance, 0.5);

            const gain = Math.pow(10, sub.gain / 20);
            const amplitude = gain / safeDistance;

            const phase =
                -omega * safeDistance / speed
                -omega * sub.delay / 1000
                +(sub.polarity < 0 ? Math.PI : 0);

            real += amplitude * Math.cos(phase);
            imaginary += amplitude * Math.sin(phase);
        }

        return Math.hypot(real, imaginary);
    }

    function decibels(value, reference = 1) {
        if (value < 0 || reference <= 0) {
            throw new Error("Invalid pressure value");
        }

        return 20 * Math.log10(
            Math.max(value / reference, 1e-12)
        );
    }

    function createGrid(options) {
        const {
            width,
            height,
            rangeX,
            rangeY,
            frequency,
            speed,
            subs
        } = options;

        if (
            width <= 0 || height <= 0 ||
            rangeX <= 0 || rangeY <= 0
        ) {
            throw new Error("Invalid grid dimensions");
        }

        const data = new Float32Array(width * height);

        for (let py = 0; py < height; py++) {
            for (let px = 0; px < width; px++) {

                const x = (px / (width - 1)) * rangeX;
                const y = ((height / 2 - py) / height) * rangeY;

                data[py * width + px] =
                    pressureAt(x, y, frequency, speed, subs);
            }
        }

        return data;
    }

    return Object.freeze({
        wavelength,
        phaseDelay,
        pressureAt,
        decibels,
        createGrid
    });

})();
