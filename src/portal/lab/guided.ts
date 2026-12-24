/**
 * The guided model builder: choices made in a form, turned into the scikit-learn code that
 * does the same thing. The code is shown and run as an ordinary cell, so the form is a way of
 * writing Python, not a way of avoiding it.
 */
export interface GuidedChoice {
  task: 'classification' | 'regression' | 'clustering';
  target: string;
  idColumn: string;
  numeric: string[];
  categorical: string[];
  impute: 'median' | 'mean';
  scale: boolean;
  algorithm: string;
  param: number;
  validation: 'holdout' | 'cv';
}

export const ALGORITHMS: Record<string, { label: string; task: GuidedChoice['task']; param?: { name: string; label: string; initial: number; min: number; max: number } }> = {
  logistic: { label: 'Logistic regression', task: 'classification' },
  tree: { label: 'Decision tree', task: 'classification', param: { name: 'max_depth', label: 'Maximum depth', initial: 4, min: 1, max: 20 } },
  forest: { label: 'Random forest', task: 'classification', param: { name: 'n_estimators', label: 'Number of trees', initial: 100, min: 10, max: 300 } },
  knn: { label: 'K nearest neighbours', task: 'classification', param: { name: 'n_neighbors', label: 'Neighbours (k)', initial: 5, min: 1, max: 30 } },
  linear: { label: 'Linear regression', task: 'regression' },
  ridge: { label: 'Ridge regression', task: 'regression', param: { name: 'alpha', label: 'Alpha', initial: 1, min: 0, max: 100 } },
  forest_reg: { label: 'Random forest', task: 'regression', param: { name: 'n_estimators', label: 'Number of trees', initial: 100, min: 10, max: 300 } },
  kmeans: { label: 'K-means', task: 'clustering', param: { name: 'n_clusters', label: 'Clusters (k)', initial: 3, min: 2, max: 12 } },
};

const MODEL: Record<string, (p: number) => { from: string; make: string }> = {
  logistic: () => ({ from: 'from sklearn.linear_model import LogisticRegression', make: 'LogisticRegression(max_iter=1000, random_state=42)' }),
  tree: p => ({ from: 'from sklearn.tree import DecisionTreeClassifier', make: `DecisionTreeClassifier(max_depth=${p}, random_state=42)` }),
  forest: p => ({ from: 'from sklearn.ensemble import RandomForestClassifier', make: `RandomForestClassifier(n_estimators=${p}, random_state=42)` }),
  knn: p => ({ from: 'from sklearn.neighbors import KNeighborsClassifier', make: `KNeighborsClassifier(n_neighbors=${p})` }),
  linear: () => ({ from: 'from sklearn.linear_model import LinearRegression', make: 'LinearRegression()' }),
  ridge: p => ({ from: 'from sklearn.linear_model import Ridge', make: `Ridge(alpha=${p})` }),
  forest_reg: p => ({ from: 'from sklearn.ensemble import RandomForestRegressor', make: `RandomForestRegressor(n_estimators=${p}, random_state=42)` }),
  kmeans: p => ({ from: 'from sklearn.cluster import KMeans', make: `KMeans(n_clusters=${p}, n_init=10, random_state=42)` }),
};

const list = (names: string[]) => `[${names.map(n => JSON.stringify(n)).join(', ')}]`;

export const guidedCode = (c: GuidedChoice): string => {
  const model = (MODEL[c.algorithm] ?? MODEL.logistic)(c.param);
  const lines: string[] = [
    '# Written by the guided model builder. Every choice in the form is a line here: change either.',
    'from sklearn.compose import ColumnTransformer',
    'from sklearn.pipeline import Pipeline',
    'from sklearn.impute import SimpleImputer',
    `from sklearn.preprocessing import OneHotEncoder${c.scale ? ', StandardScaler' : ''}`,
    model.from,
  ];
  if (c.task !== 'clustering') lines.push(c.validation === 'cv' ? 'from sklearn.model_selection import cross_val_score' : 'from sklearn.model_selection import train_test_split');
  lines.push('',
    `numeric = ${list(c.numeric)}`,
    `categorical = ${list(c.categorical)}`,
    '',
    'prepare = ColumnTransformer([',
    `    ("numbers", Pipeline([("fill", SimpleImputer(strategy="${c.impute}"))${c.scale ? ', ("scale", StandardScaler())' : ''}]), numeric),`,
    '    ("categories", Pipeline([("fill", SimpleImputer(strategy="most_frequent")), ("encode", OneHotEncoder(handle_unknown="ignore"))]), categorical),',
    '])',
    `model = Pipeline([("prepare", prepare), ("model", ${model.make})])`,
    '',
    'X = df[numeric + categorical]');
  if (c.task === 'clustering') {
    lines.push('model.fit(X)', 'df["cluster"] = model.named_steps["model"].labels_', 'df["cluster"].value_counts()');
    return lines.join('\n');
  }
  const scoring = c.task === 'classification' ? 'accuracy' : 'r2';
  lines.push(`y = df[${JSON.stringify(c.target)}]`, '');
  if (c.validation === 'cv') {
    lines.push(`scores = cross_val_score(model, X, y, cv=5, scoring="${scoring}")`,
      `print("5-fold ${scoring}:", scores.round(3), "mean", round(scores.mean(), 3))`);
  } else {
    lines.push('X_train, X_valid, y_train, y_valid = train_test_split(X, y, test_size=0.2, random_state=42)',
      'model.fit(X_train, y_train)',
      `print("Validation ${scoring}:", round(model.score(X_valid, y_valid), 3))`);
  }
  lines.push('',
    '# Train on all the training data, then predict the rows that will be scored.',
    'model.fit(X, y)',
    `predictions = pd.DataFrame({${JSON.stringify(c.idColumn)}: test[${JSON.stringify(c.idColumn)}], ${JSON.stringify(c.target)}: model.predict(test[numeric + categorical])})`,
    'predictions.head()');
  return lines.join('\n');
};
