// TEST ONLY. ACV-2.8 Predictive Selection testbench. New file; the RTL it instantiates is not edited.
// ARM=0: testbench-only predictive selector around the untouched engine pair of scp4d_hybrid_ff
//        (scp4d_ede_coh K1 + scp4d_fsd_n_coh N=4) with the same coherence wiring as scp4d_hybrid_ff.
// ARM=1: pure K1 (scp4d_ede_coh). ARM=2: pure N=4 full scan (scp4d_fsd_n_coh).
// ARM=3: scp4d_hybrid_ff v0.1.30 (PERCENT 8, HOLD 1) as the comparison baseline.
// Frozen mechanisms (docs/acv/acv-2-8-predictive-prereg.md):
//  Lookahead  - every beat streams into N=4 at its native 1 beat/clock while the first LA_DEPTH beats are kept in
//               a lookahead buffer. Once a frame reaches KREPLAY+1 events it is N=4 at zero added cost. A frame that
//               ends with <= KREPLAY events is known exactly and is replayed into K1 (each replay clock counted).
//  Prediction - per-frame class history (dense if events >= DENSE_EV). For period p in 1..PMAX the trailing run of
//               h[i]==h[i-p] is measured; the longest run wins. Detects steady, alternating (p=2), bursty (p=6)
//               and phase shifts (run breaks, so confidence drops).
//  Fallback   - K1-direct only when the winning period is confident (run >= max(2,p)) and predicts sparse.
//               Otherwise lookahead (N=4 is the safe default). In K1-direct, once TESC events were taken, a
//               selector eof closes the K1 part and the rest of the frame goes to N=4 (exact: one scan covers it).
// Every clock from reset release through done is counted. Software simulation only. Power is needs real board.
`timescale 1ns/1ps
`default_nettype none
module scp4d_acv28_predictive_tb;
  parameter integer ARM = 0;
  parameter integer PERCENT = 8;
  parameter integer HOLD = 1;
  parameter integer ADDR_W = 8;
  parameter integer KREPLAY = 12;
  parameter integer DENSE_EV = 16;
  parameter integer TESC = 16;
  parameter integer PMAX = 8;
  localparam integer LA_DEPTH = 16;
  localparam integer MAX_T = 65536;
  localparam integer MAX_CLK = 20000000;
  localparam integer M_LA = 0, M_KD = 1, M_RP = 2, M_ESC = 3;

  reg clk = 0, rst = 1;
  reg in_valid = 0, in_event = 0, in_eof = 0, in_last = 0;
  reg [ADDR_W-1:0] in_elem = 0;
  reg signed [31:0] in_code = 0;
  reg [ADDR_W:0] cfg_D = 0;

  wire in_ready, out_valid, out_decision, out_eof, sel_fsd, done, err;
  wire [ADDR_W-1:0] out_elem;
  wire [3:0] out_hit, out_dec_n, err_code;
  wire [4*ADDR_W-1:0] out_elem_n;
  wire [31:0] evals, cycles;

  reg [ADDR_W-1:0] mem_elem [0:MAX_T-1];
  reg signed [31:0] mem_code [0:MAX_T-1];
  reg mem_event [0:MAX_T-1];
  reg mem_eof [0:MAX_T-1];
  reg mem_last [0:MAX_T-1];
  integer ntok, idx, frame, clocks, fd, r;
  reg [1023:0] path;

  // Predictive selector state (ARM 0).
  reg [1:0] mode = M_LA;
  reg [1:0] pred_mode = M_LA;
  integer pidx = 0, cnt = 0, ftok = 0, rp = 0, fk = 0, synth_issued = 0, synth_seen = 0;
  reg [63:0] hist = 0;
  reg [ADDR_W-1:0] lab_elem [0:LA_DEPTH-1];
  reg signed [31:0] lab_code [0:LA_DEPTH-1];
  reg lab_event [0:LA_DEPTH-1];
  reg lab_eof [0:LA_DEPTH-1];
  reg lab_last [0:LA_DEPTH-1];

  wire ede_ready, fsd_ready, ede_ov, ede_od, ede_oe, fsd_oe, ede_done, fsd_done, ede_err, fsd_err;
  wire [ADDR_W-1:0] ede_oelem;
  wire [3:0] fsd_hit, fsd_dec, ede_ecode, fsd_ecode;
  wire [4*ADDR_W-1:0] fsd_elems;
  wire [31:0] ede_evals, fsd_evals, ede_cycles, fsd_cycles;
  wire lane_we;
  wire [ADDR_W-1:0] lane_row;
  wire [3:0] lane_live, lane_dec;
  wire [127:0] lane_code;

  wire have = (pidx < ntok);
  wire [ADDR_W-1:0] t_elem = mem_elem[pidx];
  wire signed [31:0] t_code = mem_code[pidx];
  wire t_event = mem_event[pidx];
  wire t_eof = mem_eof[pidx];
  wire t_last = mem_last[pidx];
  wire both_rdy = ede_ready && fsd_ready && !rst;
  wire esc_now = (mode == M_KD) && (cnt >= TESC);
  wire [31:0] e_tot = cnt + (t_event ? 1 : 0);
  wire la_commit = t_eof && (e_tot > KREPLAY);

  reg k_iv, k_event, k_eof, k_last, f_iv, f_event, f_eof, f_last, g_we;
  reg [ADDR_W-1:0] k_elem, f_elem;
  reg signed [31:0] k_code, f_code;
  always @(*) begin
    k_iv = 0; k_event = 0; k_eof = 0; k_last = 0; k_elem = 0; k_code = 0;
    f_iv = 0; f_event = 0; f_eof = 0; f_last = 0; f_elem = t_elem; f_code = t_code; g_we = 0;
    case (mode)
      M_LA: if (have) begin
        f_iv = both_rdy; f_event = t_event; f_eof = la_commit; f_last = la_commit && t_last;
        g_we = both_rdy && t_event;
      end
      M_ESC: if (have) begin
        f_iv = both_rdy; f_event = t_event; f_eof = t_eof; f_last = t_last;
        g_we = both_rdy && t_event;
      end
      M_KD: if (have) begin
        if (esc_now) begin
          k_iv = both_rdy; k_eof = 1;
        end else begin
          k_iv = both_rdy; k_elem = t_elem; k_code = t_code; k_event = t_event; k_eof = t_eof; k_last = t_last;
          f_iv = both_rdy && t_event; f_event = 1;
        end
      end
      default: begin
        k_iv = both_rdy; k_elem = lab_elem[rp]; k_code = lab_code[rp]; k_event = lab_event[rp];
        k_eof = lab_eof[rp]; k_last = lab_last[rp];
      end
    endcase
  end

  // Prediction: longest trailing periodic run over the class history, h includes frame t.
  function [1:0] predict(input [63:0] h, input integer t);
    integer p, i, L, bestL, bestP;
    reg run;
    begin
      bestL = -1; bestP = 1;
      for (p = 1; p <= PMAX; p = p + 1) begin
        L = 0; run = 1;
        for (i = t; i >= 0; i = i - 1)
          if (run && i - p >= 0 && h[i] == h[i - p]) L = L + 1; else run = 0;
        if (L > bestL) begin bestL = L; bestP = p; end
      end
      if (bestL >= ((bestP > 2) ? bestP : 2) && h[t + 1 - bestP] == 1'b0) predict = M_KD;
      else predict = M_LA;
    end
  endfunction

  generate
    if (ARM == 0) begin : pr
      assign in_ready = both_rdy;
      assign out_valid = ede_ov;
      assign out_elem = ede_oelem;
      assign out_decision = ede_od;
      assign out_hit = fsd_hit;
      assign out_elem_n = fsd_elems;
      assign out_dec_n = fsd_dec;
      assign out_eof = ede_oe || fsd_oe;
      assign sel_fsd = 1'b0;
      assign done = ede_done || fsd_done;
      assign err = ede_err || fsd_err;
      assign err_code = ede_err ? ede_ecode : fsd_ecode;
      assign evals = ede_evals + fsd_evals;
      assign cycles = 32'd0;
      scp4d_ede_coh #(.ADDR_W(ADDR_W), .FAN(4)) ede (
        .clk(clk), .rst(rst), .mode_relations(1'b0), .threshold(32'sd0), .cfg_D(cfg_D),
        .cfg_we(1'b0), .cfg_src({ADDR_W{1'b0}}), .cfg_tgt({4*ADDR_W{1'b0}}), .cfg_vld(4'b0),
        .in_valid(k_iv), .in_ready(ede_ready), .in_elem(k_elem), .in_code(k_code),
        .in_event(k_event), .in_eof(k_eof), .in_last(k_last),
        .out_valid(ede_ov), .out_elem(ede_oelem), .out_decision(ede_od), .out_eof(ede_oe),
        .done(ede_done), .err(ede_err), .err_code(ede_ecode), .evals(ede_evals), .cycles(ede_cycles),
        .upd_we(lane_we), .upd_row(lane_row), .upd_live(lane_live), .upd_dec(lane_dec), .upd_code(lane_code),
        .ing_we(g_we), .ing_elem(f_elem), .ing_code(f_code));
      scp4d_fsd_n_coh #(.ADDR_W(ADDR_W), .N(4)) fsd (
        .clk(clk), .rst(rst), .threshold(32'sd0), .cfg_D(cfg_D),
        .in_valid(f_iv), .in_ready(fsd_ready), .in_elem(f_elem), .in_code(f_code),
        .in_event(f_event), .in_eof(f_eof), .in_last(f_last),
        .out_hit(fsd_hit), .out_elem_n(fsd_elems), .out_dec_n(fsd_dec), .out_eof(fsd_oe),
        .done(fsd_done), .err(fsd_err), .err_code(fsd_ecode), .evals(fsd_evals), .cycles(fsd_cycles),
        .lane_we(lane_we), .lane_row(lane_row), .lane_live(lane_live), .lane_dec(lane_dec), .lane_code(lane_code),
        .ext_we(ede_ov), .ext_elem(ede_oelem), .ext_dec(ede_od));
    end else if (ARM == 3) begin : hy
      scp4d_hybrid_ff #(.ADDR_W(ADDR_W), .FAN(4), .PERCENT(PERCENT), .HOLD(HOLD)) dut (
        .clk(clk), .rst(rst), .mode_relations(1'b0), .threshold(32'sd0), .cfg_D(cfg_D),
        .cfg_we(1'b0), .cfg_src({ADDR_W{1'b0}}), .cfg_tgt({4*ADDR_W{1'b0}}), .cfg_vld(4'b0),
        .in_valid(in_valid), .in_ready(in_ready), .in_elem(in_elem), .in_code(in_code),
        .in_event(in_event), .in_eof(in_eof), .in_last(in_last),
        .out_valid(out_valid), .out_elem(out_elem), .out_decision(out_decision),
        .out_hit(out_hit), .out_elem_n(out_elem_n), .out_dec_n(out_dec_n), .out_eof(out_eof),
        .sel_fsd(sel_fsd), .done(done), .err(err), .err_code(err_code), .evals(evals), .cycles(cycles));
    end else if (ARM == 1) begin : k1
      assign out_hit = 4'b0;
      assign out_elem_n = {4*ADDR_W{1'b0}};
      assign out_dec_n = 4'b0;
      assign sel_fsd = 1'b0;
      scp4d_ede_coh #(.ADDR_W(ADDR_W), .FAN(4)) dut (
        .clk(clk), .rst(rst), .mode_relations(1'b0), .threshold(32'sd0), .cfg_D(cfg_D),
        .cfg_we(1'b0), .cfg_src({ADDR_W{1'b0}}), .cfg_tgt({4*ADDR_W{1'b0}}), .cfg_vld(4'b0),
        .in_valid(in_valid), .in_ready(in_ready), .in_elem(in_elem), .in_code(in_code),
        .in_event(in_event), .in_eof(in_eof), .in_last(in_last),
        .out_valid(out_valid), .out_elem(out_elem), .out_decision(out_decision), .out_eof(out_eof),
        .done(done), .err(err), .err_code(err_code), .evals(evals), .cycles(cycles),
        .upd_we(1'b0), .upd_row({ADDR_W{1'b0}}), .upd_live(4'b0), .upd_dec(4'b0), .upd_code(128'b0),
        .ing_we(1'b0), .ing_elem({ADDR_W{1'b0}}), .ing_code(32'sd0));
    end else begin : n4
      wire n_we;
      wire [ADDR_W-1:0] n_row;
      wire [3:0] n_live, n_dec;
      wire [127:0] n_code;
      assign out_valid = 1'b0;
      assign out_elem = {ADDR_W{1'b0}};
      assign out_decision = 1'b0;
      assign sel_fsd = 1'b1;
      scp4d_fsd_n_coh #(.ADDR_W(ADDR_W), .N(4)) dut (
        .clk(clk), .rst(rst), .threshold(32'sd0), .cfg_D(cfg_D),
        .in_valid(in_valid), .in_ready(in_ready), .in_elem(in_elem), .in_code(in_code),
        .in_event(in_event), .in_eof(in_eof), .in_last(in_last),
        .out_hit(out_hit), .out_elem_n(out_elem_n), .out_dec_n(out_dec_n), .out_eof(out_eof),
        .done(done), .err(err), .err_code(err_code), .evals(evals), .cycles(cycles),
        .lane_we(n_we), .lane_row(n_row), .lane_live(n_live), .lane_dec(n_dec), .lane_code(n_code),
        .ext_we(1'b0), .ext_elem({ADDR_W{1'b0}}), .ext_dec(1'b0));
    end
  endgenerate

  always #5 clk = ~clk;

  task present(input integer i);
    begin
      in_elem = mem_elem[i];
      in_code = mem_code[i];
      in_event = mem_event[i];
      in_eof = mem_eof[i];
      in_last = mem_last[i];
    end
  endtask

  initial begin
    if (!$value$plusargs("tokens=%s", path)) $fatal(1, "missing +tokens");
    if (!$value$plusargs("D=%d", r)) $fatal(1, "missing +D");
    cfg_D = r[ADDR_W:0];
    fd = $fopen(path, "r");
    if (fd == 0) $fatal(1, "open");
    ntok = 0;
    while (!$feof(fd) && ntok < MAX_T) begin
      r = $fscanf(fd, "%d %d %d %d %d\n", mem_elem[ntok], mem_code[ntok], mem_event[ntok], mem_eof[ntok], mem_last[ntok]);
      if (r == 5) ntok = ntok + 1;
    end
    $fclose(fd);
    idx = 0; frame = 0; clocks = 0;
    repeat (2) @(posedge clk);
    #1 rst = 0;
    if (ARM != 0) begin
      present(0);
      in_valid = 1;
    end
  end

  // Selector registers (ARM 0). Nonblocking, so the engines sample this clock's beat first.
  always @(posedge clk) if (!rst && ARM == 0) begin
    case (mode)
      M_LA: if (f_iv) begin
        if (ftok < LA_DEPTH) begin
          lab_elem[ftok] <= t_elem; lab_code[ftok] <= t_code; lab_event[ftok] <= t_event;
          lab_eof[ftok] <= t_eof; lab_last[ftok] <= t_last;
        end
        pidx <= pidx + 1;
        if (t_eof) begin
          hist[fk] <= (e_tot >= DENSE_EV);
          pred_mode <= predict(hist | ((e_tot >= DENSE_EV) ? (64'd1 << fk) : 64'd0), fk);
          $display("SEL %0d %0d %0d", fk, la_commit ? 0 : 1, e_tot);
          fk <= fk + 1; cnt <= 0; ftok <= 0;
          if (la_commit) mode <= predict(hist | ((e_tot >= DENSE_EV) ? (64'd1 << fk) : 64'd0), fk);
          else begin mode <= M_RP; rp <= 0; end
        end else begin
          cnt <= e_tot; ftok <= ftok + 1;
        end
      end
      M_RP: if (k_iv) begin
        if (lab_eof[rp]) mode <= pred_mode;
        else rp <= rp + 1;
      end
      M_KD: if (k_iv) begin
        if (esc_now) begin
          synth_issued <= synth_issued + 1;
          mode <= M_ESC;
        end else begin
          pidx <= pidx + 1;
          if (t_eof) begin
            hist[fk] <= (e_tot >= DENSE_EV);
            mode <= predict(hist | ((e_tot >= DENSE_EV) ? (64'd1 << fk) : 64'd0), fk);
            $display("SEL %0d 2 %0d", fk, e_tot);
            fk <= fk + 1; cnt <= 0; ftok <= 0;
          end else cnt <= e_tot;
        end
      end
      default: if (f_iv) begin
        pidx <= pidx + 1;
        if (t_eof) begin
          hist[fk] <= (e_tot >= DENSE_EV);
          mode <= predict(hist | ((e_tot >= DENSE_EV) ? (64'd1 << fk) : 64'd0), fk);
          $display("SEL %0d 3 %0d", fk, e_tot);
          fk <= fk + 1; cnt <= 0; ftok <= 0;
        end else cnt <= e_tot;
      end
    endcase
  end

  // clocks counts every clock from reset release through the clock that raises done.
  always @(posedge clk) if (!rst) begin
    clocks = clocks + 1;
    if (ARM != 0 && in_valid && in_ready) begin
      if (idx + 1 == ntok) in_valid <= 0;
      else begin
        idx = idx + 1;
        present(idx);
      end
    end
    if (out_valid) $display("CHG %0d %0d %0d", frame, out_elem, out_decision);
    if (out_hit[0]) $display("CHG %0d %0d %0d", frame, out_elem_n[ADDR_W-1:0], out_dec_n[0]);
    if (out_hit[1]) $display("CHG %0d %0d %0d", frame, out_elem_n[2*ADDR_W-1:ADDR_W], out_dec_n[1]);
    if (out_hit[2]) $display("CHG %0d %0d %0d", frame, out_elem_n[3*ADDR_W-1:2*ADDR_W], out_dec_n[2]);
    if (out_hit[3]) $display("CHG %0d %0d %0d", frame, out_elem_n[4*ADDR_W-1:3*ADDR_W], out_dec_n[3]);
    if (out_eof) begin
      if (ARM == 0 && synth_seen < synth_issued) synth_seen = synth_seen + 1;
      else begin
        $display("FRAME %0d %0d", frame, sel_fsd);
        frame = frame + 1;
      end
    end
    if (done || err) begin
      $display("TOTAL ok=%0d frames=%0d err=%0d cycles=%0d evals=%0d clocks=%0d ntok=%0d", (done && !err), frame, err, cycles, evals, clocks, ntok);
      $finish;
    end
    if (clocks > MAX_CLK) begin
      $display("TOTAL ok=0 frames=%0d err=%0d cycles=%0d evals=%0d clocks=%0d ntok=%0d", frame, err, cycles, evals, clocks, ntok);
      $finish;
    end
  end
endmodule
`default_nettype wire
