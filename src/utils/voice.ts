/** The Pokédex talks: its own entries by speech synthesis, and each Pokémon's cry. */

let listener: ((talking: boolean) => void) | null = null;
export function onTalking(callback: ((talking: boolean) => void) | null): void {
  listener = callback;
}

export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Speak, or stop if already speaking. */
export function speak(text: string): void {
  if (!canSpeak) return;
  const synth = window.speechSynthesis;
  if (synth.speaking) {
    synth.cancel();
    listener?.(false);
    return;
  }
  const line = new SpeechSynthesisUtterance(text);
  const voices = synth.getVoices().filter(v => v.lang.startsWith('en'));
  line.voice = voices.find(v => /Daniel|Alex|Aaron|Fred/.test(v.name)) ?? voices[0] ?? null;
  line.lang = 'en-US';
  line.pitch = 0.75;
  line.rate = 1.02;
  line.onstart = () => listener?.(true);
  line.onend = line.onerror = () => listener?.(false);
  synth.speak(line);
}

export function hush(): void {
  if (canSpeak) window.speechSynthesis.cancel();
  listener?.(false);
}

const CRIES = 'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/legacy';
export const canPlayCries = typeof Audio !== 'undefined' && new Audio().canPlayType('audio/ogg; codecs="vorbis"') !== '';
export function playCry(species: number): void {
  const cry = new Audio(`${CRIES}/${species}.ogg`);
  cry.volume = 0.5;
  cry.play().catch(() => undefined);
}
