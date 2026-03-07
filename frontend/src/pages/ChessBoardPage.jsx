import React from 'react';
import { useChessGame } from '../hooks/useChessGame';
import Header from '../components/Header';
import LeftSidebar from '../components/LeftSidebar';
import RightSidebar from '../components/RightSidebar';
import GameControls from '../components/GameControls';
import EvaluationBar from '../components/EvaluationBar';
import { Chessboard } from 'react-chessboard';

const ChessBoardPage = () => {
  const {
    position,
    selected,
    targets,
    turn,
    castling,
    history,
    timeline,
    navIndex,
    setNavIndex,
    whiteAI,
    setWhiteAI,
    blackAI,
    setBlackAI,
    orientation,
    setOrientation,
    analysis,
    enPassantTarget,
    boardWidth,
    boardContainerRef,
    onSquareClick,
    onPieceDrop,
    resetBoard,
    loadPGN,
    evalPercent,
    displayScore,
    currentTurn,
  } = useChessGame();

  return (
    <div className="flex flex-col flex-1 font-sans overflow-hidden p-4 lg:p-6 bg-white">
      <Header />
      <main className="max-w-[1600px] mx-auto w-full flex gap-6 flex-1 min-h-0 justify-between">
        <LeftSidebar 
          history={history} 
          navIndex={navIndex} 
          setNavIndex={setNavIndex} 
          timeline={timeline} 
          resetBoard={resetBoard} 
          loadPGN={loadPGN}
        />
        <section className="flex-1 flex flex-col items-center justify-center min-w-0">
          <GameControls 
            turn={turn} 
            whiteAI={whiteAI} 
            setWhiteAI={setWhiteAI} 
            blackAI={blackAI} 
            setBlackAI={setBlackAI} 
            orientation={orientation} 
            setOrientation={setOrientation} 
          />
          <div className="board-and-eval" ref={boardContainerRef}>
            <EvaluationBar 
              percent={evalPercent} 
              display={displayScore} 
              orientation={orientation} 
            />
            <div className="chessboard-wrapper">
              <Chessboard
                id="MainBoard"
                boardWidth={boardWidth}
                position={position}
                onPieceDrop={onPieceDrop}
                onSquareClick={onSquareClick}
                boardOrientation={orientation}
                customDarkSquareStyle={{ backgroundColor: '#769656' }}
                customLightSquareStyle={{ backgroundColor: '#eeeed2' }}
                customSquareStyles={{
                  ...targets.reduce((acc, sq) => ({ ...acc, [sq]: { background: 'rgba(255, 255, 0, 0.4)' } }), {}),
                  ...(selected && { [selected]: { background: 'rgba(255, 255, 0, 0.4)' } })
                }}
              />
            </div>
          </div>
          <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mt-6">
            Click to select and move. Drag a piece anywhere. Right-click twice to draw an arrow.
          </p>
        </section>
        <RightSidebar 
          analysis={analysis} 
          navIndex={navIndex} 
          turn={currentTurn} 
          timeline={timeline}
        />
      </main>
    </div>
  );
};

export default ChessBoardPage;
