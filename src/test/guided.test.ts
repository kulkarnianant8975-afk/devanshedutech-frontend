import { describe, it, expect } from 'vitest';
import { GuidedChoice, guidedCode } from '../portal/lab/guided';

const base: GuidedChoice = {
  task: 'classification', target: 'passed', idColumn: 'student', numeric: ['hours', 'attendance'], categorical: ['city'],
  impute: 'median', scale: true, algorithm: 'forest', param: 150, validation: 'holdout',
};

describe('guided model builder', () => {
  it('writes the code for the choices made, with fixed seeds so a run can be repeated', () => {
    const code = guidedCode(base);
    expect(code).toContain('numeric = ["hours", "attendance"]');
    expect(code).toContain('categorical = ["city"]');
    expect(code).toContain('SimpleImputer(strategy="median")');
    expect(code).toContain('StandardScaler()');
    expect(code).toContain('RandomForestClassifier(n_estimators=150, random_state=42)');
    expect(code).toContain('train_test_split(X, y, test_size=0.2, random_state=42)');
    expect(code).toContain('predictions = pd.DataFrame({"student": test["student"], "passed": model.predict(test[numeric + categorical])})');
  });

  it('uses cross-validation and the right score for regression', () => {
    const code = guidedCode({ ...base, task: 'regression', algorithm: 'ridge', param: 2, validation: 'cv', scale: false, target: 'score' });
    expect(code).toContain('Ridge(alpha=2)');
    expect(code).toContain('cross_val_score(model, X, y, cv=5, scoring="r2")');
    expect(code).not.toContain('StandardScaler');
  });

  it('clusters without a target and without predictions', () => {
    const code = guidedCode({ ...base, task: 'clustering', algorithm: 'kmeans', param: 4 });
    expect(code).toContain('KMeans(n_clusters=4, n_init=10, random_state=42)');
    expect(code).not.toContain('predictions');
    expect(code).not.toContain('y = df');
  });

  it('quotes column names, so an awkward name cannot break out of the code', () => {
    const code = guidedCode({ ...base, numeric: ['a"]; import os #'], categorical: [] });
    expect(code).toContain('numeric = ["a\\"]; import os #"]');
  });
});
