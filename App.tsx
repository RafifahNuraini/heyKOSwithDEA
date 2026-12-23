import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import DashboardMutasi from './src/components/DashboardMutasi';
import {
  ambilKategori,
  ambilMutasi,
  simpanKategori,
  simpanMutasi,
} from './src/storage/mutasiStorage';
import { eksporMutasiKeExcel } from './src/exporters/exportExcel';
import { TipeTransaksi, Transaksi } from './src/types/transaksi';
import {
  FilterDashboard,
  filterTransaksiPeriode,
} from './src/utils/rekapDashboard';
import {
  ambilTema,
  NamaTema,
  simpanTema,
  TEMA_LIST,
} from './src/theme/temaAplikasi';

function formatRupiah(angka: number): string {
  return `Rp ${angka.toLocaleString('id-ID')}`;
}

function getDefaultFilter(): FilterDashboard {
  const now = new Date();
  const tanggal = now.toISOString().slice(0, 10);
  const bulan = tanggal.slice(0, 7);
  const tahun = tanggal.slice(0, 4);
  return {
    mode: 'bulanan',
    tanggal,
    bulan,
    tanggalMulai: `${bulan}-01`,
    tanggalAkhir: tanggal,
    tahun,
  };
}

const FONT_IOS = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

export default function App() {
  const [mutasi, setMutasi] = useState<Transaksi[]>([]);
  const [kategoriList, setKategoriList] = useState<string[]>([]);
  const [kategori, setKategori] = useState<string>('Makan');
  const [kategoriBaru, setKategoriBaru] = useState('');
  const [tipe, setTipe] = useState<TipeTransaksi>('keluar');
  const [keterangan, setKeterangan] = useState('');
  const [nominalText, setNominalText] = useState('');
  const [buktiUri, setBuktiUri] = useState<string | undefined>(undefined);

  const [tipeDashboard, setTipeDashboard] = useState<TipeTransaksi>('keluar');
  const [filter, setFilter] = useState<FilterDashboard>(getDefaultFilter);
  const [kategoriDipilih, setKategoriDipilih] = useState<string | null>(null);
  const [temaKey, setTemaKey] = useState<NamaTema>('pink');

  const tema = TEMA_LIST[temaKey];

  useEffect(() => {
    ambilMutasi().then(setMutasi);
    ambilKategori().then((daftar) => {
      setKategoriList(daftar);
      if (daftar.length > 0) {
        setKategori(daftar[0]);
      }
    });
    ambilTema().then(setTemaKey);
  }, []);

  const saldoTerakhir = useMemo(() => {
    return mutasi.length > 0 ? mutasi[0].saldo_akhir : 0;
  }, [mutasi]);

  const totalMasuk = useMemo(
    () =>
      mutasi
        .filter((item) => item.tipe === 'masuk')
        .reduce((acc, item) => acc + item.nominal, 0),
    [mutasi]
  );

  const totalKeluar = useMemo(
    () =>
      mutasi
        .filter((item) => item.tipe === 'keluar')
        .reduce((acc, item) => acc + item.nominal, 0),
    [mutasi]
  );

  const mutasiTampil = useMemo(() => {
    const periode = filterTransaksiPeriode(mutasi, filter).filter(
      (trx) => trx.tipe === tipeDashboard
    );
    if (!kategoriDipilih) return periode;
    return periode.filter((trx) => trx.kategori === kategoriDipilih);
  }, [mutasi, filter, tipeDashboard, kategoriDipilih]);

  async function tambahKategoriBaru(namaInput?: string) {
    const bersih = (namaInput ?? kategoriBaru).trim();
    if (!bersih) return kategori;

    const sudahAda = kategoriList.find(
      (k) => k.toLowerCase() === bersih.toLowerCase()
    );
    const finalKategori = sudahAda ?? bersih;

    if (!sudahAda) {
      const updated = [...kategoriList, bersih];
      setKategoriList(updated);
      await simpanKategori(updated);
    }

    setKategori(finalKategori);
    setKategoriBaru('');
    return finalKategori;
  }

  async function ambilFotoStruk() {
    const izin = await ImagePicker.requestCameraPermissionsAsync();
    if (!izin.granted) {
      Alert.alert('Izin ditolak', 'Aktifkan izin kamera untuk memotret struk.');
      return;
    }

    const hasil = await ImagePicker.launchCameraAsync({ quality: 0.6 });
    if (!hasil.canceled && hasil.assets.length > 0) {
      setBuktiUri(hasil.assets[0].uri);
    }
  }

  async function tambahTransaksi() {
    const nominal = Number(nominalText.replace(/[^0-9]/g, ''));
    if (!keterangan.trim() || !nominal || nominal <= 0) {
      Alert.alert('Data belum lengkap', 'Isi keterangan dan nominal yang valid.');
      return;
    }

    const kategoriFinal = kategoriBaru.trim()
      ? await tambahKategoriBaru(kategoriBaru)
      : kategori;

    const now = new Date();
    const tanggal = now.toISOString().slice(0, 10);
    const jam = now.toTimeString().slice(0, 5);

    const baru: Transaksi = {
      id: `${Date.now()}`,
      tanggal,
      jam,
      keterangan: keterangan.trim(),
      kategori: kategoriFinal,
      tipe,
      nominal,
      saldo_akhir: 0,
      bukti_uri: buktiUri,
    };

    const updated = await simpanMutasi([...mutasi, baru]);
    setMutasi(updated);
    setKeterangan('');
    setNominalText('');
    setBuktiUri(undefined);
  }

  async function handleExport(itemsTerfilter: Transaksi[]) {
    const target = itemsTerfilter.length > 0 ? itemsTerfilter : mutasi;
    if (target.length === 0) {
      Alert.alert('Kosong', 'Belum ada transaksi untuk diekspor.');
      return;
    }
    try {
      await eksporMutasiKeExcel(target, `mutasi-${filter.mode}.xlsx`);
    } catch {
      Alert.alert('Gagal ekspor', 'File Excel tidak dapat dibuat.');
    }
  }

  const headerElement = useMemo(
    () => (
      <View>
        <View style={styles.topHeader}>
          <View>
            <Text style={[styles.pageTitle, { color: tema.text }]}>
              Mutasi Kos
            </Text>
            <Text style={[styles.pageSubtitle, { color: tema.muted }]}>
              Ringkasan arus kas
            </Text>
          </View>
          <View style={styles.temaRow}>
            {(['pink', 'biru'] as NamaTema[]).map((key) => {
              const item = TEMA_LIST[key];
              const aktif = temaKey === key;
              return (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.temaBtn,
                    {
                      backgroundColor: aktif ? item.primary : tema.surface,
                      borderColor: item.border,
                    },
                  ]}
                  onPress={() => {
                    setTemaKey(key);
                    void simpanTema(key);
                  }}
                >
                  <Text
                    style={[
                      styles.temaText,
                      { color: aktif ? '#FFFFFF' : tema.text },
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View
          style={[
            styles.saldoCard,
            { backgroundColor: tema.primary, shadowColor: tema.primaryShadow },
          ]}
        >
          <Text style={styles.saldoLabel}>Saldo Mutasi Anak Kos</Text>
          <Text style={styles.saldoValue}>{formatRupiah(saldoTerakhir)}</Text>
          <View style={styles.saldoMetaRow}>
            <View style={styles.saldoMetaCol}>
              <Text style={styles.saldoMetaLabel}>Pemasukan</Text>
              <Text style={styles.saldoMetaVal}>{formatRupiah(totalMasuk)}</Text>
            </View>
            <View style={styles.saldoMetaCol}>
              <Text style={styles.saldoMetaLabel}>Pengeluaran</Text>
              <Text style={styles.saldoMetaVal}>
                {formatRupiah(totalKeluar)}
              </Text>
            </View>
            <View style={styles.saldoMetaCol}>
              <Text style={styles.saldoMetaLabel}>Entri</Text>
              <Text style={styles.saldoMetaVal}>{mutasi.length}</Text>
            </View>
          </View>
        </View>

        <DashboardMutasi
          mutasi={mutasi}
          tipeDashboard={tipeDashboard}
          onChangeTipeDashboard={setTipeDashboard}
          filter={filter}
          onChangeFilter={setFilter}
          kategoriDipilih={kategoriDipilih}
          onPilihKategori={setKategoriDipilih}
          onExportExcel={handleExport}
          tema={tema}
        />

        <View style={[styles.formCard, { backgroundColor: tema.surface }]}>
          <Text style={[styles.formTitle, { color: tema.text }]}>
            Tambah Transaksi
          </Text>
          <View style={styles.row}>
            <TouchableOpacity
              style={[
                styles.tipeBtn,
                tipe === 'keluar' && styles.tipeKeluarActive,
              ]}
              onPress={() => setTipe('keluar')}
            >
              <Text style={styles.btnTextLight}>Keluar (-)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tipeBtn, tipe === 'masuk' && styles.tipeMasukActive]}
              onPress={() => setTipe('masuk')}
            >
              <Text style={styles.btnTextLight}>Masuk (+)</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            style={[
              styles.input,
              { borderColor: tema.border, color: tema.text },
            ]}
            placeholder="Keterangan (misal: Makan siang warteg)"
            placeholderTextColor={tema.muted}
            value={keterangan}
            onChangeText={setKeterangan}
          />

          <TextInput
            style={[
              styles.input,
              { borderColor: tema.border, color: tema.text },
            ]}
            placeholder="Nominal (misal: 18000)"
            placeholderTextColor={tema.muted}
            keyboardType="numeric"
            value={nominalText}
            onChangeText={setNominalText}
          />

          <View style={styles.row}>
            <TextInput
              style={[
                styles.input,
                { flex: 1, borderColor: tema.border, color: tema.text },
              ]}
              placeholder="Kategori baru (misal: Galon)"
              placeholderTextColor={tema.muted}
              value={kategoriBaru}
              onChangeText={setKategoriBaru}
            />
            <TouchableOpacity
              style={[styles.kameraBtn, { backgroundColor: tema.primarySoft }]}
              onPress={() => tambahKategoriBaru()}
            >
              <Text style={[styles.btnTextDark, { color: tema.text }]}>
                + Kategori
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.kategoriRow}>
            {kategoriList.map((item) => {
              const aktif = kategori === item;
              return (
                <TouchableOpacity
                  key={item}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: aktif ? tema.primary : tema.chipBg,
                    },
                  ]}
                  onPress={() => setKategori(item)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: aktif ? '#FFFFFF' : tema.text },
                    ]}
                  >
                    {item}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.row}>
            <TouchableOpacity
              style={[styles.kameraBtn, { backgroundColor: tema.primarySoft }]}
              onPress={ambilFotoStruk}
            >
              <Text style={[styles.btnTextDark, { color: tema.text }]}>
                {buktiUri ? 'Ganti Struk' : 'Foto Struk'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.simpanBtn, { backgroundColor: tema.primary }]}
              onPress={tambahTransaksi}
            >
              <Text style={styles.btnTextLight}>Simpan</Text>
            </TouchableOpacity>
          </View>

          {buktiUri && (
            <Image source={{ uri: buktiUri }} style={styles.previewStruk} />
          )}
        </View>

        <View style={styles.listHeaderRow}>
          <Text style={[styles.listHeaderTitle, { color: tema.text }]}>
            Riwayat {tipeDashboard === 'keluar' ? 'Expenses' : 'Income'}
            {kategoriDipilih ? ` • ${kategoriDipilih}` : ''}
          </Text>
          {kategoriDipilih && (
            <TouchableOpacity onPress={() => setKategoriDipilih(null)}>
              <Text style={[styles.resetText, { color: tema.primary }]}>
                Reset
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    ),
    [
      tema,
      temaKey,
      saldoTerakhir,
      totalMasuk,
      totalKeluar,
      mutasi,
      tipeDashboard,
      filter,
      kategoriDipilih,
      tipe,
      keterangan,
      nominalText,
      kategoriBaru,
      kategoriList,
      kategori,
      buktiUri,
    ]
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: tema.bg }]}>
      <FlatList
        data={mutasiTampil}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={headerElement}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <View style={[styles.itemCard, { backgroundColor: tema.surface }]}>
            <View style={styles.itemLeft}>
              <Text style={[styles.itemTitle, { color: tema.text }]}>
                {item.keterangan}
              </Text>
              <Text style={[styles.itemSub, { color: tema.muted }]}>
                {item.kategori} • {item.tanggal} {item.jam}
              </Text>
              {item.bukti_uri && (
                <Image
                  source={{ uri: item.bukti_uri }}
                  style={styles.thumbStruk}
                />
              )}
            </View>
            <Text
              style={[
                styles.itemNominal,
                item.tipe === 'masuk' ? styles.masukText : styles.keluarText,
              ]}
            >
              {item.tipe === 'masuk' ? '+' : '-'}
              {formatRupiah(item.nominal)}
            </Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topHeader: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  pageTitle: {
    fontFamily: FONT_IOS,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  pageSubtitle: {
    fontFamily: FONT_IOS,
    fontSize: 13,
    marginTop: 2,
  },
  temaRow: { flexDirection: 'row', gap: 6 },
  temaBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  temaText: {
    fontFamily: FONT_IOS,
    fontSize: 11,
    fontWeight: '600',
  },
  saldoCard: {
    marginHorizontal: 14,
    marginVertical: 10,
    padding: 20,
    borderRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
    elevation: 6,
  },
  saldoLabel: {
    fontFamily: FONT_IOS,
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '500',
  },
  saldoValue: {
    fontFamily: FONT_IOS,
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.8,
    marginTop: 6,
  },
  saldoMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  saldoMetaCol: { flex: 1 },
  saldoMetaLabel: {
    fontFamily: FONT_IOS,
    fontSize: 11,
    color: 'rgba(255,255,255,0.8)',
  },
  saldoMetaVal: {
    fontFamily: FONT_IOS,
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
    marginTop: 2,
  },
  formCard: {
    marginHorizontal: 14,
    padding: 16,
    borderRadius: 22,
    gap: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  formTitle: {
    fontFamily: FONT_IOS,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  row: { flexDirection: 'row', gap: 8 },
  tipeBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
  },
  tipeKeluarActive: { backgroundColor: '#EF4444' },
  tipeMasukActive: { backgroundColor: '#10B981' },
  input: {
    fontFamily: FONT_IOS,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: '#F8FAFC',
    fontSize: 14,
  },
  kategoriRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  chipText: {
    fontFamily: FONT_IOS,
    fontSize: 12,
    fontWeight: '500',
  },
  kameraBtn: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  simpanBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnTextLight: {
    fontFamily: FONT_IOS,
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
  btnTextDark: {
    fontFamily: FONT_IOS,
    fontWeight: '600',
    fontSize: 13,
  },
  previewStruk: {
    width: '100%',
    height: 136,
    borderRadius: 16,
    marginTop: 4,
  },
  listHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 18,
    marginTop: 16,
    marginBottom: 6,
  },
  listHeaderTitle: {
    fontFamily: FONT_IOS,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  resetText: {
    fontFamily: FONT_IOS,
    fontSize: 13,
    fontWeight: '600',
  },
  listContent: { paddingBottom: 28, gap: 10 },
  itemCard: {
    marginHorizontal: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderRadius: 18,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  itemLeft: { flex: 1, paddingRight: 10 },
  itemTitle: {
    fontFamily: FONT_IOS,
    fontSize: 15,
    fontWeight: '600',
  },
  itemSub: {
    fontFamily: FONT_IOS,
    fontSize: 12,
    marginTop: 3,
  },
  thumbStruk: { width: 64, height: 64, borderRadius: 12, marginTop: 8 },
  itemNominal: {
    fontFamily: FONT_IOS,
    fontSize: 14,
    fontWeight: '700',
  },
  masukText: { color: '#16A34A' },
  keluarText: { color: '#DC2626' },
});
