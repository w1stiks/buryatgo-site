/* BuryatGo — проверка произношения через vosk-browser и vosk-model-small-ru-0.22 */
(function () {
  'use strict';

  function modelUrl() {
    return new URL('models/vosk-model-small-ru-0.22.tar.gz', document.baseURI || location.href).href;
  }

  let model = null;
  let loading = null;

  function ensureModel() {
    if (model) return Promise.resolve(model);
    if (loading) return loading;
    if (typeof Vosk === 'undefined' || typeof Vosk.Model !== 'function') {
      return Promise.reject(new Error('Распознавание не загрузилось'));
    }
    const url = modelUrl();
    const m = new Vosk.Model(url);
    loading = new Promise(function (resolve, reject) {
      let settled = false;
      const finish = function (err, value) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) {
          loading = null;
          reject(err);
        } else {
          model = value;
          loading = null;
          resolve(value);
        }
      };
      const timer = setTimeout(function () {
        finish(new Error('Модель слишком долго скачивается'));
      }, 180000);
      m.on('load', function (message) {
        if (message && message.result) finish(null, m);
        else finish(new Error('Модель не открылась'));
      });
      m.on('error', function (message) {
        finish(new Error((message && message.error) || 'Не удалось открыть модель'));
      });
    });
    return loading;
  }

  function recognize(durationMs) {
    durationMs = durationMs || 2800;
    return ensureModel().then(function (m) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Микрофон недоступен');
      }
      return navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }
      }).then(function (stream) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const audioContext = new AudioCtx();
        const source = audioContext.createMediaStreamSource(stream);
        const processor = audioContext.createScriptProcessor(4096, 1, 1);
        const mute = audioContext.createGain();
        mute.gain.value = 0;
        const recognizer = new m.KaldiRecognizer(audioContext.sampleRate);
        let finalText = '';
        let partial = '';
        recognizer.on('result', function (msg) {
          const t = msg && msg.result && msg.result.text;
          if (t) finalText = t;
        });
        recognizer.on('partialresult', function (msg) {
          const t = msg && msg.result && msg.result.partial;
          if (t) partial = t;
        });
        processor.onaudioprocess = function (e) {
          try { recognizer.acceptWaveform(e.inputBuffer); } catch (err) {}
        };
        source.connect(processor);
        processor.connect(mute);
        mute.connect(audioContext.destination);
        const resume = audioContext.state === 'suspended' && audioContext.resume
          ? audioContext.resume()
          : Promise.resolve();
        return Promise.resolve(resume).then(function () {
          return new Promise(function (resolve) {
            setTimeout(function () {
              try { processor.onaudioprocess = null; } catch (e) {}
              try { processor.disconnect(); } catch (e) {}
              try { source.disconnect(); } catch (e) {}
              try { mute.disconnect(); } catch (e) {}
              stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
              const heard = (finalText || partial || '').trim();
              audioContext.close().catch(function () {});
              try { recognizer.remove(); } catch (e) {}
              resolve(heard);
            }, durationMs);
          });
        });
      });
    });
  }

  function fold(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[үұ]/g, 'у')
      .replace(/ө/g, 'о')
      .replace(/һ/g, '')
      .replace(/[^a-zа-я0-9\s]/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function levenshtein(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    const prev = new Array(n + 1);
    const cur = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      cur[0] = i;
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= n; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= n; j++) prev[j] = cur[j];
    }
    return prev[n];
  }

  function isSimilar(recognized, expected) {
    const a = fold(recognized);
    const b = fold(expected);
    if (!a || !b) return false;
    if (a === b || a.indexOf(b) >= 0 || b.indexOf(a) >= 0) return true;
    const words = a.split(' ');
    for (let i = 0; i < words.length; i++) {
      if (words[i] === b || (b.length > 2 && words[i].indexOf(b) >= 0)) return true;
    }
    return levenshtein(a, b) <= Math.max(1, Math.floor(b.length * 0.4));
  }

  function humanError(e) {
    const n = ((e && (e.name || '')) + ' ' + ((e && e.message) || '')).toLowerCase();
    if (/notallowed|permission|denied|запрещ/.test(n)) return 'Разрешите микрофон в браузере';
    if (/notfound|requested device/.test(n)) return 'Микрофон не найден';
    if (/модел|vosk|скач/.test(n)) return 'Не скачалась модель речи. Нужен интернет';
    return 'Не получилось записать. Попробуйте ещё раз';
  }

  window.BG_SPEECH = {
    ensureModel: ensureModel,
    recognize: recognize,
    isSimilar: isSimilar,
    humanError: humanError,
    get modelUrl() { return modelUrl(); }
  };
})();
