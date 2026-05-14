import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  root: {flex: 1},
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 24,
  },
  card: {width: '100%', maxWidth: 480},
  backBtn: {alignSelf: 'flex-start', paddingVertical: 4, marginBottom: 4},
  backText: {fontSize: 13, fontWeight: '600'},
  brand: {fontSize: 22, fontWeight: '900', letterSpacing: 2, textAlign: 'center'},
  title: {fontSize: 16, fontWeight: '700', marginTop: 14, marginBottom: 16, textAlign: 'center'},
  field: {marginBottom: 10},
  errorText: {fontSize: 13, marginBottom: 8, textAlign: 'center'},
  linkBtn: {marginTop: 16, alignItems: 'center'},
  linkText: {fontSize: 13},
});
