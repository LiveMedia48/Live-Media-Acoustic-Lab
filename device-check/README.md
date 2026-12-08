# Live Media Acoustic Analyzer — Device Check

Stage 1 browser audio-input test for Focusrite Scarlett 2i2 2nd Gen and other browser-visible audio interfaces.

## Use
1. Connect the Scarlett to Windows and install the official Focusrite 2nd Gen driver.
2. Publish this folder through GitHub Pages (the parent repository must have Pages enabled).
3. Open the HTTPS page in Chrome or Edge.
4. Click Enable audio input and grant microphone permission.
5. Select Scarlett input, choose requested sample rate, and inspect the live peak meter.

## Limitations
This stage checks browser device visibility and live input level only. It does not yet provide calibrated SPL, dual-channel transfer function, magnitude, phase, coherence, impulse response, or subwoofer alignment. Browser audio may resample or limit channel count; verify the actual values shown. Accurate transfer-function work requires synchronized channels and a suitable electrical reference. Never connect amplifier speaker outputs directly to interface inputs.