import { store } from './store';

const levels = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };

export function DifficultyPicker() {
  return <div class="difficulty" role="group" aria-label="Computer difficulty">
    <b>Computer</b>
    {(['easy', 'normal', 'hard'] as const).map(level =>
      <button type="button" key={level} data-level={level}
        aria-pressed={store.settings.difficulty === level}
        onClick={() => store.set({ difficulty: level })}>{levels[level]}</button>)}
  </div>;
}
