/**
 * Zero-allocation Mid/Side Stereo Imager AudioWorkletProcessor.
 * - width = 0.0 -> pure mono
 * - width = 1.0 -> natural stereo
 * - width > 1.0 -> widened stereo image
 */
class StereoImagerProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'width', defaultValue: 1.0, minValue: 0.0, maxValue: 2.0 }];
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || input.length === 0 || !output || output.length < 2) {
      return true;
    }

    const outL = output[0];
    const outR = output[1];
    const inL = input[0];
    const inR = input.length > 1 ? input[1] : input[0];
    const widthParam = parameters.width;
    const isConst = widthParam.length === 1;

    for (let i = 0; i < outL.length; i++) {
      const w = isConst ? widthParam[0] : widthParam[i];
      const mid = (inL[i] + inR[i]) * 0.5;
      const side = (inL[i] - inR[i]) * 0.5 * w;
      outL[i] = mid + side;
      outR[i] = mid - side;
    }
    return true;
  }
}

registerProcessor('stereo-imager-processor', StereoImagerProcessor);
