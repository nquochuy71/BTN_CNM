import { Audio } from 'expo-av';

const INCOMING_RINGTONE_ASSET = require('../../assets/sounds/call.mp3');
const OUTGOING_RINGBACK_ASSET = require('../../assets/sounds/ringbacktone.mp3');
const REJECTED_BURST_ASSET = require('../../assets/sounds/reject-burst.wav');

class CallToneService {
  private incomingSound: Audio.Sound | null = null;
  private outgoingSound: Audio.Sound | null = null;
  private rejectedSound: Audio.Sound | null = null;
  private audioModeConfigured = false;

  private async ensureAudioMode() {
    if (this.audioModeConfigured) return;

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      staysActiveInBackground: false,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
    });

    this.audioModeConfigured = true;
  }

  private async createAssetLoopingSound(asset: number): Promise<Audio.Sound | null> {
    try {
      await this.ensureAudioMode();

      const { sound } = await Audio.Sound.createAsync(
        asset,
        {
          shouldPlay: true,
          isLooping: true,
          volume: 1,
        }
      );

      return sound;
    } catch (error) {
      console.warn('[CallToneService] Unable to create asset looping sound:', error);
      return null;
    }
  }

  private async createAssetOneShotSound(asset: number): Promise<Audio.Sound | null> {
    try {
      await this.ensureAudioMode();

      const { sound } = await Audio.Sound.createAsync(
        asset,
        {
          shouldPlay: true,
          isLooping: false,
          volume: 1,
        }
      );

      return sound;
    } catch (error) {
      console.warn('[CallToneService] Unable to create one-shot sound:', error);
      return null;
    }
  }

  private async ensureSoundIsPlaying(sound: Audio.Sound): Promise<boolean> {
    try {
      const status = await sound.getStatusAsync();
      if (!status.isLoaded) {
        return false;
      }

      if (status.isPlaying) {
        return true;
      }

      await sound.playAsync();
      return true;
    } catch {
      return false;
    }
  }

  async playIncomingRingtone() {
    if (this.incomingSound) {
      const isPlaying = await this.ensureSoundIsPlaying(this.incomingSound);
      if (isPlaying) {
        return;
      }

      await this.stopIncomingRingtone();
    }

    this.incomingSound = await this.createAssetLoopingSound(INCOMING_RINGTONE_ASSET);
  }

  async stopIncomingRingtone() {
    if (!this.incomingSound) return;

    try {
      await this.incomingSound.stopAsync();
    } catch {
      // Ignore stop errors.
    }

    try {
      await this.incomingSound.unloadAsync();
    } catch {
      // Ignore unload errors.
    }

    this.incomingSound = null;
  }

  async playOutgoingRingback() {
    if (this.outgoingSound) {
      const isPlaying = await this.ensureSoundIsPlaying(this.outgoingSound);
      if (isPlaying) {
        return;
      }

      await this.stopOutgoingRingback();
    }

    this.outgoingSound = await this.createAssetLoopingSound(OUTGOING_RINGBACK_ASSET);
  }

  async stopOutgoingRingback() {
    if (!this.outgoingSound) return;

    try {
      await this.outgoingSound.stopAsync();
    } catch {
      // Ignore stop errors.
    }

    try {
      await this.outgoingSound.unloadAsync();
    } catch {
      // Ignore unload errors.
    }

    this.outgoingSound = null;
  }

  async playRejectedBurst() {
    await this.stopRejectedBurst();

    const sound = await this.createAssetOneShotSound(REJECTED_BURST_ASSET);
    if (!sound) return;

    this.rejectedSound = sound;
    sound.setOnPlaybackStatusUpdate((status) => {
      if (!status.isLoaded || !status.didJustFinish) {
        return;
      }

      void this.stopRejectedBurst();
    });
  }

  async stopRejectedBurst() {
    if (!this.rejectedSound) return;

    try {
      await this.rejectedSound.stopAsync();
    } catch {
      // Ignore stop errors.
    }

    try {
      this.rejectedSound.setOnPlaybackStatusUpdate(null);
      await this.rejectedSound.unloadAsync();
    } catch {
      // Ignore unload errors.
    }

    this.rejectedSound = null;
  }

  async stopAll() {
    await Promise.allSettled([
      this.stopIncomingRingtone(),
      this.stopOutgoingRingback(),
      this.stopRejectedBurst(),
    ]);
  }
}

export const callToneService = new CallToneService();
