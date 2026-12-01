/**
 * Type shim for signalsmith-stretch@1.3.2 (MIT, Geraint Luff / Signalsmith
 * Audio Ltd.). The package ships JavaScript only, so the surface we use is
 * declared here from its README and source.
 */
declare module 'signalsmith-stretch' {
  interface SignalsmithFactory {
    (
      audioContext: AudioContext,
      options?: AudioWorkletNodeOptions,
    ): Promise<AudioNode>;
    /** Set before first use to load the worklet from an explicit URL. */
    moduleUrl?: string;
  }
  const factory: SignalsmithFactory;
  export default factory;
}
