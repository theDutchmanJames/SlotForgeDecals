// The data model's type, for files that require('../renderer/model.js') instead of using the global
// DM: `/** @type {DMApi} */ (require('../renderer/model.js'))`. (A plain `typeof DM` there would
// point at the local variable being declared.)
type DMApi = typeof DM;
