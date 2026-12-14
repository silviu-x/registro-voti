import {core} from './core.js';

export const subjectKey = name => core('key', {name});
export const resolveSubject = (name, names) => core('resolve', {name, names});
