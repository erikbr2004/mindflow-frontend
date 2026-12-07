// Address of the MindFlow API and the OAuth2 client this front-end logs in with.
// Open the front-end at http://localhost:4200: it is the origin the API allows in its CORS settings,
// and the refresh token cookie is only shared between localhost addresses
export const environment = {
  apiUrl: 'http://localhost:8080',
  oauthClientId: 'mindflow-web',
  // A browser app cannot hide a secret. It is acceptable for the course's password flow;
  // a production app would log in with the authorization code flow and PKCE instead
  oauthClientSecret: 'web@123',
};
